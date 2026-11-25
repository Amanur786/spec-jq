# Notice

The files under `examples/` are converted from jq's test file `tests/jq.test` at tag `jq-1.8.2`
(https://github.com/jqlang/jq). Each case's filter, input and expected outputs are jq's; the conversion added its
`id`, `leaf`, `needs` and `source` fields and the JSON shape, and left out the tests `examples/README.md` names. jq is
distributed under the MIT licence; its copyright and permission notice, from the `COPYING` file at that tag, follows
and applies to those files.

```
jq is copyright (C) 2012 Stephen Dolan

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

No other file of this repository is adapted from another work. Code a contributor ports from gojq or jaq (both MIT)
keeps that project's copyright and permission notice beside the ported code, as their licences require.
