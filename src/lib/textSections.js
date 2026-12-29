// The layout every customer text uses: one blank line between sections. A section
// is a line, or an array of lines that belong together (a link goes on its own
// line). Empty lines and empty sections are left out, so there is never a gap
// for something the booking or the business does not have.
/** @param {(string | null | undefined | false | (string | null | undefined | false)[])[]} sections */
export function textSections(sections) {
  return sections
    .map((s) => (Array.isArray(s) ? s : [s]).map((l) => (l || "").trim()).filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}
