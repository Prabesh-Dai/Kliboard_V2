import { Language, LanguageSupport, defineLanguageFacet, languageDataProp } from "@codemirror/language";
import { StateEffect, StateField } from "@codemirror/state";
import { GFM, parser } from "@lezer/markdown";
import { hasMarkdown } from "@/lib/markdown";

const languageData = defineLanguageFacet({});

export const markdownParser = parser.configure([
  GFM,
  { props: [languageDataProp.add({ Document: languageData })] },
]);

// @codemirror/lang-markdown would also bundle HTML, CSS and JavaScript parsers
export const markdownLanguage = new LanguageSupport(
  new Language(languageData, markdownParser, [], "markdown")
);

export const setRawText = StateEffect.define<boolean>();

interface Formatting {
  isRaw: boolean;
  isOn: boolean;
}

export const formatting = StateField.define<Formatting>({
  create: (state) => ({ isRaw: false, isOn: hasMarkdown(state.doc.toString()) }),
  update(value, tr) {
    let isRaw = value.isRaw;
    for (const effect of tr.effects) if (effect.is(setRawText)) isRaw = effect.value;
    if (!tr.docChanged && isRaw === value.isRaw) return value;
    const isOn = !isRaw && hasMarkdown(tr.newDoc.toString());
    return isRaw === value.isRaw && isOn === value.isOn ? value : { isRaw, isOn };
  },
});
