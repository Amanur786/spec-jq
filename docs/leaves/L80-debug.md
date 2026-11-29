# L80-debug

`debug`, `debug(msgs)` and `stderr` pass the input on unchanged; `jq()` writes
nothing anywhere, so the error stream jq would write to stays silent.
`debug(msgs)` runs `msgs` on the input first and discards its outputs: the
input comes out once however many outputs `msgs` made, none included, and an
error `msgs` raises is the program's error.
