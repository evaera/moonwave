import assert from "node:assert/strict"
import test from "node:test"
import { apiTableOfContents, groupApiMembers } from "../src/apiCategories.js"

const member = (name, tags, fields) => ({ name, tags, ...fields })

test("category links use the same section-specific IDs as the body groups", () => {
  const raw = {
    types: [],
    properties: [member("data", ["Core"])],
    functions: [
      member("run", ["Field Types", "Core"]),
      member("other", ["Field-Types"]),
      member("symbols", ["%"]),
      member("moreSymbols", ["?"]),
      member("functions-core"), // reserve existing member anchors first
    ],
  }
  const tags = ["Core", "Field Types", "Field-Types", "%", "?", "Core"]
  const sections = groupApiMembers(raw, raw, tags)
  const groups = sections.flatMap((s) => s.groups.filter((g) => g.id))
  const ids = [
    "properties-core",
    "functions-core-2",
    "functions-field-types",
    "functions-field-types-2",
    "functions-category",
    "functions-category-2",
  ]
  assert.deepEqual(groups.map((g) => g.id), ids)
  const toc = apiTableOfContents("Example", sections)
  assert.deepEqual(
    toc.filter((item) => ids.includes(item.id)).map((item) => item.id),
    ids
  )
  const links = toc.filter((item) => item.id === "run")
  assert.equal(links.length, 2)
  assert.ok(links.every((item) => item.level === 4))
})

test("private-only categories disappear without changing public category IDs", () => {
  const raw = {
    types: [],
    properties: [member("privateProp", ["Field Types"], { private: true })],
    functions: [
      member("privateFn", ["Field Types"], { private: true }),
      member("visible", ["Field-Types"]),
      member("skipped", ["Not Shown"], { ignore: true }),
    ],
  }
  const tags = ["Field Types", "Field-Types", "Not Shown"]
  const toc = (includePrivate) => {
    const visible = Object.fromEntries(
      Object.entries(raw).map(([section, members]) => [
        section,
        members.filter((m) => !m.ignore && (!m.private || includePrivate)),
      ])
    )
    return apiTableOfContents("Example", groupApiMembers(raw, visible, tags))
  }
  assert.deepEqual(
    toc(false).map((item) => item.id),
    ["functions", "functions-field-types-2", "visible"]
  )
  assert.ok(toc(true).some((item) => item.id === "functions-field-types-2"))
  assert.ok(toc(true).some((item) => item.id === "properties-field-types"))
  assert.ok(toc(true).every((item) => !item.id.includes("not-shown")))
})

test("without categories, keep body order, member URLs and existing TOC labels", () => {
  const raw = {
    types: [],
    properties: [],
    functions: [
      member("z", [], { function_type: "method" }),
      member("__call", []),
      member("a", ["unused"], { function_type: "static" }),
    ],
  }
  const sections = groupApiMembers(raw, raw)
  const toc = apiTableOfContents("Example", sections)
  assert.deepEqual(sections[0].groups, [{ members: raw.functions }])
  assert.deepEqual(
    toc.slice(1).map((item) => item.value),
    [":z", "Example()", ".a"].sort((a, b) => a.localeCompare(b))
  )
  assert.deepEqual(toc.slice(1).map((item) => item.id).sort(), ["__call", "a", "z"])
  assert.ok(toc.slice(1).every((item) => item.level === 3))
})

test("the heading and the HTML TOC both treat category labels as text", () => {
  const raw = {
    types: [member("T", ["A&B <types>"])],
    properties: [],
    functions: [],
  }
  const groups = groupApiMembers(raw, raw, ["A&B <types>"])
  assert.equal(groups[0].groups[0].label, "A&B <types>")
  assert.equal(apiTableOfContents("Example", groups)[1].value, "A&amp;B &lt;types&gt;")
})
