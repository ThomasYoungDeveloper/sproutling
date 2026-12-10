/**
 * The version of the game's code in this install. "Send Sproutling Update" stamps it with the time of the
 * update (minutes since 1970) before sending, so every update is newer than the last. When Tom opens an
 * update, the server raises app_config.min_content to it and older installs get the "Time to update" screen.
 */
export const CONTENT_VERSION = 16;
