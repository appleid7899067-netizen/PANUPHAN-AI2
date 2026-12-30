import { assertActiveEnvironment } from "#/utils/assert-active-environment";
import { RemoteWorkspace } from "@openhands/typescript-client/workspace/remote-workspace";
import { ConversationClient } from "@openhands/typescript-client/clients";
import { getAgentServerClientOptions } from "#/api/agent-server-client-options";
import { isRetryableError } from "#/api/with-retry";
import { getActiveBackend } from "#/api/backend-registry/active-store";
import { waitForCloudConversationRuntime } from "#/api/cloud/conversation-runtime";
import type { AppConversation } from "#/api/conversation-service/agent-server-conversation-service.types";
import type { FileUploadSuccessResponse } from "#/api/open-hands.types";
import {
  buildWorkspaceUploadPath,
  getSafeUploadFileName,
  resolveConversationUploadWorkingDir,
} from "#/api/workspace-upload-path";

const FILE_UPLOAD_CONCURRENCY = 5;

export interface ConversationRuntimeContext {
  conversationUrl: string | null;
  sessionApiKey: string | null;
}

/**
 * Resolve the sandbox runtime URL + session key needed for file upload and
 * send-event calls. Cloud conversations only exist on the provisioned runtime,
 * not on the bundled local agent-server.
 */
export async function resolveConversationRuntime(
  conversationId: string,
  currentConversation?: AppConversation | null,
): Promise<ConversationRuntimeContext> {
  if (
    currentConversation?.id === conversationId &&
    currentConversation.conversation_url?.trim() &&
    currentConversation.session_api_key?.trim()
  ) {
    return {
      conversationUrl: currentConversation.conversation_url.trim(),
      sessionApiKey: currentConversation.session_api_key.trim(),
    };
  }

  if (getActiveBackend().backend.kind === "cloud") {
    // Poll briefly: a just-READY sandbox may not have published its
    // runtime coordinates to the App API yet.
    return waitForCloudConversationRuntime(conversationId);
  }

  return { conversationUrl: null, sessionApiKey: null };
}

function requireCloudRuntime(
  runtime: ConversationRuntimeContext,
): ConversationRuntimeContext & {
  conversationUrl: string;
  sessionApiKey: string;
} {
  if (!runtime.conversationUrl || !runtime.sessionApiKey) {
    throw new Error(
      "Conversation sandbox is still starting. Wait for it to finish, then try again.",
    );
  }
  return {
    conversationUrl: runtime.conversationUrl,
    sessionApiKey: runtime.sessionApiKey,
  };
}

/**
 * Upload attachments into the conversation workspace. Local conversations use
 * the bundled agent-server; cloud conversations target the provisioned runtime.
 */
export async function uploadFilesToConversation(
  conversationId: string,
  files: File[],
  currentConversation?: AppConversation | null,
  prefetchedRuntime?: ConversationRuntimeContext | null,
): Promise<FileUploadSuccessResponse> {
  const environment = getActiveBackend();
  const runtime =
    prefetchedRuntime ??
    (await resolveConversationRuntime(conversationId, currentConversation));
  assertActiveEnvironment(environment);
  const isCloud = environment.backend.kind === "cloud";

  const sessionApiKey =
    currentConversation?.id === conversationId
      ? (currentConversation.session_api_key ?? runtime.sessionApiKey)
      : runtime.sessionApiKey;
  const conversationUrl =
    currentConversation?.id === conversationId
      ? (currentConversation.conversation_url ?? runtime.conversationUrl)
      : runtime.conversationUrl;

  if (isCloud) {
    const cloudRuntime = requireCloudRuntime({
      conversationUrl,
      sessionApiKey,
    });
    const conversation = await new ConversationClient(
      getAgentServerClientOptions({ conversationId, ...cloudRuntime }),
    ).getConversation(conversationId);
    try {
      assertActiveEnvironment(environment);
    } catch (error) {
      // The org/backend switched while the runtime lookup was in flight:
      // report every file as skipped (same shape as a per-file upload
      // failure) instead of throwing mid-send.
      return {
        uploaded_files: [],
        skipped_files: files.map((file) => ({
          name: file.name,
          reason: error instanceof Error ? error.message : "Upload failed",
        })),
      };
    }
    const workspace = conversation.workspace;
    if (
      !workspace ||
      typeof workspace !== "object" ||
      !("working_dir" in workspace) ||
      typeof workspace.working_dir !== "string" ||
      !workspace.working_dir.trim()
    ) {
      throw new Error("Conversation workspace is unavailable.");
    }
    return uploadFilesToRuntime({
      conversationId,
      files,
      workingDir: workspace.working_dir,
      conversationUrl: cloudRuntime.conversationUrl,
      sessionApiKey: cloudRuntime.sessionApiKey,
      // Cloud sandboxes report a relative working dir (`workspace/project`)
      // but their workspace root is at the filesystem root, while the
      // sandbox home (`/root`) is outside it. Home-anchoring would upload
      // successfully yet make every later file read fail with "Path is
      // outside the conversation workspace."
      anchorRelativeAtRoot: true,
    });
  }

  const workingDir = await resolveConversationUploadWorkingDir(
    conversationId,
    currentConversation,
  );
  assertActiveEnvironment(environment);
  return uploadFilesToRuntime({
    conversationId,
    files,
    workingDir,
    conversationUrl,
    sessionApiKey,
  });
}

async function uploadFilesToRuntime(options: {
  conversationId: string;
  files: File[];
  workingDir: string;
  conversationUrl: string | null;
  sessionApiKey: string | null;
  anchorRelativeAtRoot?: boolean;
}): Promise<FileUploadSuccessResponse> {
  const {
    files,
    workingDir,
    conversationUrl,
    sessionApiKey,
    anchorRelativeAtRoot,
  } = options;
  const environment = getActiveBackend();
  const workspace = new RemoteWorkspace(
    getAgentServerClientOptions({
      conversationId: options.conversationId,
      conversationUrl,
      sessionApiKey,
      workingDir,
    }),
  );

  const uploadFile = async (file: File) => {
    const reasonOf = (error: unknown) =>
      error instanceof Error ? error.message : "Upload failed";
    const attemptUpload = async () => {
      const safeName = getSafeUploadFileName(file.name);
      // @spec WUP-001 — Build an absolute upload path anchored against the
      // agent-server's home dir (when `workingDir` is relative) instead of
      // the filesystem root, so default local conversations land somewhere
      // writable. Cloud uploads pass `anchorRelativeAtRoot` instead: their
      // workspace root is `/workspace/project`, and a home-anchored path
      // (`/root/workspace/project/...`) is outside the containment the
      // download endpoint enforces, so the file could never be read back.
      const uploadPath = await buildWorkspaceUploadPath(
        file.name,
        workingDir,
        {
          conversationUrl,
          sessionApiKey,
        },
        { anchorRelativeAtRoot },
      );
      assertActiveEnvironment(environment);
      await workspace.fileUpload(file, uploadPath);
      return safeName;
    };
    try {
      return { uploadedFile: await attemptUpload(), skippedFile: null };
    } catch (error) {
      // One retry for transient failures (network blip, runtime briefly
      // unavailable) before the file is reported as skipped.
      if (!isRetryableError(error)) {
        return {
          uploadedFile: null,
          skippedFile: { name: file.name, reason: reasonOf(error) },
        };
      }
      try {
        await new Promise((resolve) => setTimeout(resolve, 700));
        assertActiveEnvironment(environment);
        return { uploadedFile: await attemptUpload(), skippedFile: null };
      } catch (retryError) {
        return {
          uploadedFile: null,
          skippedFile: { name: file.name, reason: reasonOf(retryError) },
        };
      }
    }
  };

  const results: Awaited<ReturnType<typeof uploadFile>>[] = [];
  for (let index = 0; index < files.length; index += FILE_UPLOAD_CONCURRENCY) {
    const batch = files.slice(index, index + FILE_UPLOAD_CONCURRENCY);
    results.push(...(await Promise.all(batch.map(uploadFile))));
  }

  return {
    uploaded_files: results.flatMap((result) =>
      result.uploadedFile ? [result.uploadedFile] : [],
    ),
    skipped_files: results.flatMap((result) =>
      result.skippedFile ? [result.skippedFile] : [],
    ),
  };
}
