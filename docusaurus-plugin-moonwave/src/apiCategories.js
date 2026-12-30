export const sectionNames = ["types", "properties", "functions"]

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// The body uses the existing member order; the TOC sorts its own entries.
export function groupApiMembers(rawClass, visibleClass, apiCategories = []) {
  const categories = [...new Set(apiCategories)]
  const used = new Set(sectionNames)
  for (const section of sectionNames) {
    for (const member of rawClass[section]) used.add(member.name)
  }

  const sections = []
  for (const section of sectionNames) {
    const members = visibleClass[section]
    const groups = []
    const categorized = new Set()
    for (const category of categories) {
      // Allocate before filtering: toggling private members must not change a URL.
      const slug = category
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
      const base = `${section}-${slug || "category"}`
      let id = base
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`
      used.add(id)

      const tagged = members.filter((member) => member.tags?.includes(category))
      if (tagged.length) {
        groups.push({ id, label: capitalize(category), members: tagged })
        tagged.forEach((member) => categorized.add(member))
      }
    }

    const untagged = members.filter((member) => !categorized.has(member))
    if (untagged.length) groups.push({ members: untagged })
    if (groups.length) {
      sections.push({ id: section, label: capitalize(section), groups })
    }
  }
  return sections
}

const memberLabel = (className, { name, function_type: type }) =>
  name === "__call"
    ? `${className}()`
    : (type === "static" ? "." : type === "method" ? ":" : "") + name

export function apiTableOfContents(className, sections) {
  const toc = []
  for (const section of sections) {
    toc.push({ id: section.id, value: section.label, level: 2 })
    for (const group of section.groups) {
      if (group.id) {
        // Docusaurus treats TOC labels as HTML, whereas Heading renders text.
        const value = group.label
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
        toc.push({ id: group.id, value, level: 3 })
      }
      const children = group.members.map((member) => ({
        id: member.name,
        value: memberLabel(className, member),
        level: group.id ? 4 : 3,
      }))
      toc.push(...children.sort((a, b) => a.value.localeCompare(b.value)))
    }
  }
  return toc
}
