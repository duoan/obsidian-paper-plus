import { expect, test } from "vitest";
import { folderToHide } from "../src/store/fileListHiding";

test("the data folder is hidden unless the setting shows it; the path is kept as it is", () => {
  expect(folderToHide({ dataFolder: "Papers/_data", showDataInFileList: false })).toBe("Papers/_data");
  expect(folderToHide({ dataFolder: "Papers/_data", showDataInFileList: true })).toBeNull();
  expect(folderToHide({ dataFolder: "", showDataInFileList: false })).toBeNull();
  expect(folderToHide({ dataFolder: 'My "Papers"/data', showDataInFileList: false })).toBe('My "Papers"/data');
});
