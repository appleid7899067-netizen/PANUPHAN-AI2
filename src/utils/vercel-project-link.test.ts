import { describe, expect, it } from "vitest";
import {
  parseProjectVercelLink,
  serializeProjectVercelLink,
  suggestVercelProjectName,
  type ProjectVercelLink,
} from "./vercel-project-link";

const link: ProjectVercelLink = {
  projectId: "prj_abc",
  projectName: "demo-site",
  teamId: "team_1",
  scope: "acme",
  url: "https://demo-site.vercel.app",
  deploymentId: "dpl_1",
  updatedAt: "2026-12-27T00:00:00.000Z",
};

describe("project Vercel link", () => {
  it("reads back what it wrote to the project's memory", () => {
    expect(parseProjectVercelLink(serializeProjectVercelLink(link))).toEqual(
      link,
    );
  });

  it("names the Vercel project in the memory file", () => {
    expect(serializeProjectVercelLink(link)).toContain(
      "publishes to the Vercel project `demo-site` in acme",
    );
  });

  it("answers null for a memory file with no link in it", () => {
    expect(parseProjectVercelLink("# Vercel\n\nNothing yet.\n")).toBeNull();
  });

  it("answers null for a broken block", () => {
    expect(parseProjectVercelLink("```json\n{not json}\n```")).toBeNull();
    expect(
      parseProjectVercelLink('```json\n{"projectId":"prj"}\n```'),
    ).toBeNull();
  });

  it("turns a project name into a Vercel project name", () => {
    expect(suggestVercelProjectName("Demo site")).toBe("demo-site");
    expect(suggestVercelProjectName("  My  Site!! ")).toBe("my-site");
    expect(suggestVercelProjectName("a".repeat(80))).toHaveLength(50);
    expect(suggestVercelProjectName("เว็บไซต์")).toBe("panuphan-project");
  });
});
