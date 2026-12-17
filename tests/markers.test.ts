import { expect, test } from "vitest";
import { authorYearMarkers, numericMarkers } from "../src/citations/markers";

const shown = (raw: string, markers: Array<{ start: number; end: number; key: unknown }>) =>
  markers.map((m) => [raw.slice(m.start, m.end), m.key]);

test("numbered citations: each number links to its own entry", () => {
  const raw = "fine-tuned models [10, 20]. Empir-\nical trends [54, 10,\n20, 49]. CLIP [80] and ranges [3–5].";
  expect(shown(raw, numericMarkers(raw))).toEqual([
    ["10", { label: 10 }],
    ["20", { label: 20 }],
    ["54", { label: 54 }],
    ["10", { label: 10 }],
    ["20", { label: 20 }],
    ["49", { label: 49 }],
    ["80", { label: 80 }],
    ["3", { label: 3 }],
    ["5", { label: 5 }],
  ]);
});

test("brackets that aren't citations: intervals, indexing, and labels of 0", () => {
  const raw = "for t ∈ [0, 1] and x[1] = y, the set [1,2] (see [12]) but not a[3] or = [4].";
  expect(shown(raw, numericMarkers(raw))).toEqual([
    ["1", { label: 1 }],
    ["2", { label: 2 }],
    ["12", { label: 12 }],
  ]);
});

test("author-year citations, in parentheses or in the sentence, across line breaks", () => {
  const raw = [
    "decoder is still recur-\nrent (Gehring et al., 2016).",
    "networks (LSTM;\nHochreiter & Schmidhuber, 1997) and (GRU; Cho et al., 2014).",
    "contexts (Bahdanau et al., 2014;\nZhou et al., 2016; Wu et al., 2016).",
    "connections (He et al.,\n2015a; Zhou et al., 2016). Elman RNNs (El-\nman, 1990) with",
    "setup of Wu et al. (2016) by 0.5 BLEU, as van den Oord et al. (2016a) did.",
  ].join(" ");
  expect(shown(raw, authorYearMarkers(raw))).toEqual([
    ["Gehring et al., 2016", { name: "gehring", year: "2016", authors: 3 }],
    ["Hochreiter & Schmidhuber, 1997", { name: "hochreiter", year: "1997", second: "schmidhuber", authors: 2 }],
    ["Cho et al., 2014", { name: "cho", year: "2014", authors: 3 }],
    ["Bahdanau et al., 2014", { name: "bahdanau", year: "2014", authors: 3 }],
    ["Zhou et al., 2016", { name: "zhou", year: "2016", authors: 3 }],
    ["Wu et al., 2016", { name: "wu", year: "2016", authors: 3 }],
    ["He et al.,\n2015a", { name: "he", year: "2015a", authors: 3 }],
    ["Zhou et al., 2016", { name: "zhou", year: "2016", authors: 3 }],
    ["El-\nman, 1990", { name: "elman", year: "1990", authors: 1 }],
    ["Wu et al. (2016", { name: "wu", year: "2016", authors: 3 }],
    ["van den Oord et al. (2016a", { name: "oord", year: "2016a", authors: 3 }],
  ]);
});

test("three authors, several years after one name, a hyphenated surname, accents", () => {
  const raw =
    "as in (Bahdanau, Cho, and Bengio, 2015) and Wu et al., 2016a, 2016b, or (Jimeno-\nYepes et al., 2017; N´ev´eol and Roux, 2018).";
  expect(shown(raw, authorYearMarkers(raw))).toEqual([
    ["Bahdanau, Cho, and Bengio, 2015", { name: "bahdanau", year: "2015", authors: 3 }],
    ["Wu et al., 2016a", { name: "wu", year: "2016a", authors: 3 }],
    ["2016b", { name: "wu", year: "2016b", authors: 3 }],
    ["Jimeno-\nYepes et al., 2017", { name: "jimeno-yepes", year: "2017", authors: 3 }],
    ["N´ev´eol and Roux, 2018", { name: "neveol", year: "2018", second: "roux", authors: 2 }],
  ]);
});

test("capitalised words before a year that aren't authors are left alone here (matching drops them)", () => {
  const raw = "In 2016, the WMT, 2016 task and Table 3, 2015 results; e.g., in January, 2016.";
  expect(shown(raw, authorYearMarkers(raw))).toEqual([
    ["In 2016", { name: "in", year: "2016", authors: 1 }],
    ["January, 2016", { name: "january", year: "2016", authors: 1 }],
  ]);
});

test("no comma before the year, as AAAI and Springer print it, and a year in brackets", () => {
  const raw = "(Gehring et al. 2017; Smith and Lee 2019) and Ng [2020], but not LeCun's 2015 work.";
  expect(shown(raw, authorYearMarkers(raw))).toEqual([
    ["Gehring et al. 2017", { name: "gehring", year: "2017", authors: 3 }],
    ["Smith and Lee 2019", { name: "smith", year: "2019", second: "lee", authors: 2 }],
    ["Ng [2020", { name: "ng", year: "2020", authors: 1 }],
  ]);
});

test("a word before the authors doesn't hide the citation, given which names the list knows", () => {
  const raw = "Finally, Abdelnabi & Fritz (2021) and However, Wang and Manning (2013), BiRNN, Schuster and Paliwal, 1997, and Tjong Kim Sang and De Meulder, 2003.";
  const known = new Set(["abdelnabi", "wang", "schuster", "sang"]);
  expect(shown(raw, authorYearMarkers(raw, (key) => "name" in key && known.has(key.name)))).toEqual([
    ["Abdelnabi & Fritz (2021", { name: "abdelnabi", year: "2021", second: "fritz", authors: 2 }],
    ["Wang and Manning (2013", { name: "wang", year: "2013", second: "manning", authors: 2 }],
    ["Schuster and Paliwal, 1997", { name: "schuster", year: "1997", second: "paliwal", authors: 2 }],
    ["Sang and De Meulder, 2003", { name: "sang", year: "2003", second: "meulder", authors: 2 }],
  ]);
});

test("a possessive (either apostrophe), on the first or second author, or a capital inside a hyphenated word isn't a citation", () => {
  const raw = "LeCun’s 2015 work, Smith and Lee’s 2019 one, the pre-Hinton, 2006 era, O'Neil's, 2001, and then (Cho, 2014).";
  expect(shown(raw, authorYearMarkers(raw))).toEqual([["Cho, 2014", { name: "cho", year: "2014", authors: 1 }]]);
});

test("a citation at the very start of the text starts at its first letter", () => {
  const raw = "Vaswani et al., 2017 introduced it.";
  expect(shown(raw, authorYearMarkers(raw))).toEqual([["Vaswani et al., 2017", { name: "vaswani", year: "2017", authors: 3 }]]);
});
