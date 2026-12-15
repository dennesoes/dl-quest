# Quest package format

The admin quest page imports and exports UTF-8 JSON files conforming to [`quest-package.schema.json`](./quest-package.schema.json). The format is versioned (`format: "dl-quest"`, `version: 1`) and currently represents Dutch (`languageCode: "nl"`) quest text, location and challenge definitions, answer feedback and scores, challenge order, location assignments, prerequisites, and access settings.

Stable `key` values identify quest, location, challenge, answer, and characteristic records inside a package. References such as `locationKey` and `prerequisiteKeys` use those keys, not database IDs. Characteristic keys are matched against the target installation; scores for characteristics that do not exist there are skipped.

Import always creates a new quest draft and new draft location/challenge records. Review and publish the imported locations and challenges from their admin pages before publishing the quest. The import keeps the source access code when available; if already in use, it assigns a unique variant and displays the resulting code. Existing published profiles in the target installation are attached, with the alphabetically first profile used as the fallback.

Media files, quest cover/location images, audio, badge rules, and profile-selection configuration are not embedded. These remain specific to the target installation. Validate generated files against the schema before importing. Imports are limited to 5 MB.
