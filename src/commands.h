// Commands from a file: every line added to <game folder>/cw3coop/commands.txt while the game runs.
#pragma once

// Runs one console command line (no line end). Called from the mod's own thread, never from the game's.
typedef void (*CommandSink)(const char *line);

// Starts watching. What is in the file already is skipped: only lines added from now on count.
void commands_start(void);

// Sets who runs the lines. Until then (NULL) each line is written to the log as not run.
void commands_set_sink(CommandSink sink);
