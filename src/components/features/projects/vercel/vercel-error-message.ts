import type { TFunction } from "i18next";
import {
  VercelPublishError,
  formatMegabytes,
  VERCEL_MAX_FILE_BYTES,
  VERCEL_MAX_TOTAL_BYTES,
} from "#/api/vercel-service/vercel-publish.api";
import { VercelApiError } from "#/api/vercel-service/vercel-service.api";
import { I18nKey } from "#/i18n/declaration";

/** One sentence for whatever a Vercel call threw, in the user's language. */
export function vercelErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof VercelPublishError) {
    if (error.code === "no-files") return t(I18nKey.VERCEL$NO_FILES);
    if (error.code === "file-too-large") {
      return t(I18nKey.VERCEL$FILE_TOO_LARGE, {
        name: error.detail ?? "",
        limit: formatMegabytes(VERCEL_MAX_FILE_BYTES),
      });
    }
    if (error.code === "total-too-large") {
      return t(I18nKey.VERCEL$TOO_LARGE, {
        limit: formatMegabytes(VERCEL_MAX_TOTAL_BYTES),
      });
    }
    return t(I18nKey.VERCEL$FAILED, { reason: error.message });
  }
  if (error instanceof VercelApiError) {
    if (error.invalidToken) return t(I18nKey.VERCEL$TOKEN_INVALID);
    return t(I18nKey.VERCEL$FAILED, { reason: error.message });
  }
  if (error instanceof Error) {
    return t(I18nKey.VERCEL$FAILED, { reason: error.message });
  }
  return t(I18nKey.VERCEL$FAILED, { reason: String(error) });
}
