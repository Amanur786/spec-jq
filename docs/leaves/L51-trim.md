# L51-trim

`trim`, `ltrim` and `rtrim` strip jq's whitespace set (Unicode White_Space, which
includes U+0085, U+00A0, U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F and
U+3000, but not U+FEFF) from both ends, the left end, and the right end. A
non-string input raises `trim input must be a string`, for all three.
