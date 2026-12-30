import { expect, test } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { validateZip } from "../lib/zip";
import { checklist } from "../lib/checklist";
import { messages } from "../lib/messages";
import { problems } from "../lib/problems";

const languages = [0, 1, 2] as const;

async function project(files: Record<string, string>) {
  const data = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)]));
  return (await validateZip(Buffer.from(zipSync(data)), new AbortController().signal)).project;
}

test("every label and recovery message has three local translations", () => {
  for (const group of [messages, problems]) {
    for (const versions of Object.values(group)) {
      expect(versions).toHaveLength(3);
      expect(versions[1]).toMatch(/[\u0900-\u097F]/);
      expect(versions.every((value: string) => value.trim().length > 0)).toBe(true);
    }
  }
});

test.each(languages)("preserves names and gives one action per item in language %i", async lang => {
  const app = await project({
    "shop/package.json": '{"name":"shop","scripts":{"start":"API_KEY=fake-secret node index.js"},"engines":{"node":"24"}}',
    "shop/schema.prisma": 'datasource db { provider = "postgresql"\n url = env("DATABASE_URL") }',
    "shop/.env.example": "DATABASE_URL=fake-secret\nNEXT_PUBLIC_TITLE=test-only-title",
    "shop/index.js": "const port = process.env.PORT || 8080;",
  });
  const steps = checklist(app, lang);
  expect(steps.map(s => s.value)).toEqual(["shop","npm start","24","PostgreSQL","DATABASE_URL","NEXT_PUBLIC_TITLE","PORT"]);
  expect(steps[4].status).toBe(messages["Likely required"][lang]);
  expect(steps[5].next).toBe(messages.public[lang]);
  expect(steps[6].next).toBe(messages.optional[lang]);
  for (const step of steps) {
    expect(step.next.length).toBeGreaterThan(10);
    if (lang === 1) expect(step.next).toMatch(/[\u0900-\u097F]/);
  }
  expect(JSON.stringify(steps)).not.toMatch(/fake-secret|test-only-title|8080/);
});

test.each(languages)("retains conflict evidence and uncertainty in language %i", async lang => {
  const app = await project({
    "package.json": '{"name":"site","engines":{"node":"20"}}',
    ".nvmrc": "22", "index.js": "process.env[dynamic]",
  });
  const steps = checklist(app, lang);
  expect(steps[1].next).toBe(messages.startUnknown[lang]);
  expect(steps[2].status).toBe(messages.Conflicting[lang]);
  expect(steps[2].detail).toContain(".nvmrc (22)");
  expect(steps[2].detail).toContain("package.json (20)");
  expect(steps[3].next).toBe(messages.dbUnknown[lang]);
  expect(steps[4].next).toBe(messages.partial[lang]);
});

test("does not offer a checklist for an unidentified app", async () => {
  const app = await project({"notes.txt":"hello"});
  for (const lang of languages) expect(checklist(app, lang)).toEqual([]);
});
