import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { feedback } from "../src/feedback.js";

const ENV = { PLANE_URL: "https://plane.invalid/", PLANE_API_KEY: "k", PLANE_WORKSPACE: "me", PLANE_ASSIGNEE: "Dev@example.com", FEEDBACK_WEBHOOK: "https://discord.invalid/hook" };
const API = "https://plane.invalid/api/v1/workspaces/me/";

/** One report sent through a made-up Plane and Discord. `answers` replaces what a call answers (a status). */
async function send(msg, { env = ENV, answers = {} } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "feedback-")), calls = [], real = globalThis.fetch;
  const json = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
  globalThis.fetch = async (url, init = {}) => {
    const path = String(url).replace(API, ""), call = `${init.method ?? "GET"} ${path.split("?")[0]}`;
    calls.push({ call, body: typeof init.body === "string" ? JSON.parse(init.body) : init.body });
    if (answers[call]) return json({}, answers[call]);
    return json({
      "GET projects/": { results: [{ id: "other", identifier: "ABC" }, { id: "p1", identifier: "SMI" }] },
      "GET projects/p1/labels/": { results: [{ id: "l-bug", name: "Bug" }, { id: "l-idea", name: "Feature" }, { id: "l-auto", name: "auto" }] },
      "GET projects/p1/modules/": { results: [{ id: "m-nertz", name: "Nertz" }, { id: "m-duel", name: "Semantle Duel" }] },
      "GET projects/p1/members/": [{ id: "u1", email: "dev@example.com" }],
      "POST assets/": { asset_id: "a1", upload_data: { url: "https://storage.invalid/up", fields: { key: "x" } } },
      "POST projects/p1/work-items/": { id: "i1", sequence_id: 801 },
      "POST https://discord.invalid/hook": { id: "1587000000000000000" },
    }[call] ?? {});
  };
  try {
    const answer = await feedback({ dir, env })(msg, "addr");
    // passed on in the background: over when the file says where it went
    for (let i = 0; i < 200; i++) {
      const [file] = (await readdir(dir)).filter((f) => f.endsWith(".json"));
      const kept = file && JSON.parse(await readFile(join(dir, file), "utf8"));
      if (kept?.sent) return { answer, kept, of: (call) => calls.filter((c) => c.call === call).map((c) => c.body), calls };
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error("never passed on");
  } finally {
    globalThis.fetch = real;
    await rm(dir, { recursive: true });
  }
}

test("a report is filed in Plane, in its module, and the Discord post is noted on it", async () => {
  const { answer, kept, of } = await send({ text: "clock <b>stuck</b>\n**Sender:** me", name: "Ann", player: "p", kind: "bug", image: `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 1]).toString("base64")}` });
  assert.equal(answer[0], 200);
  const [made] = of("POST projects/p1/work-items/");
  assert.deepEqual([made.name, made.labels, made.assignees, made.external_id], ["[FEEDBACK] clock <b>stuck</b>", ["l-bug", "l-auto"], ["u1"], kept.id]);
  assert.match(made.description_html, /^<blockquote><p>clock &lt;b&gt;stuck&lt;\/b&gt;<br>\*\*Sender:\*\* me<\/p><\/blockquote><hr><ul><li><p>kind: bug<\/p><\/li>.*<\/ul><image-component src="a1".*<p><strong>Report:<\/strong> \S+<br><strong>Sender:<\/strong> [0-9a-f]{16}<\/p>$/);
  assert.deepEqual(of("POST projects/p1/modules/m-duel/module-issues/"), [{ issues: ["i1"] }]);
  const url = "https://plane.invalid/me/browse/SMI-801/";
  assert.deepEqual(kept.sent, { plane: { identifier: "SMI-801", url }, discord: "1587000000000000000" });
  const post = JSON.parse(of("POST https://discord.invalid/hook")[0].get("payload_json"));
  assert.equal(post.embeds[0].fields.find((f) => f.name === "Plane").value, `[SMI-801](${url})`);
  assert.equal(of("PATCH projects/p1/work-items/i1/")[0].description_html, made.description_html.replace(/<\/p>$/, "<br><strong>Discord:</strong> 1587000000000000000</p>"));
});

test("Plane down, or a part of it: the report still reaches Discord, and the issue is still filed", async () => {
  const down = await send({ text: "hi", kind: "idea" }, { answers: { "GET projects/": 503 } });
  assert.deepEqual(down.kept.sent, { plane: null, discord: "1587000000000000000" });
  const part = await send({ text: "hi", kind: "idea" }, { answers: { "POST projects/p1/modules/m-duel/module-issues/": 500 } });
  assert.equal(part.kept.sent.plane.identifier, "SMI-801");
  assert.deepEqual(part.of("POST projects/p1/work-items/")[0].labels, ["l-idea", "l-auto"]);
});

test("without Plane's keys nothing is asked of it", async () => {
  const { kept, calls } = await send({ text: "hi" }, { env: { FEEDBACK_WEBHOOK: ENV.FEEDBACK_WEBHOOK, LINEAR_API_KEY: "old" } });
  assert.equal(kept.sent.plane, null);
  assert.equal(calls.length, 1);
});
