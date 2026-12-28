# Libraries kept here

The installed app loads these two files from this folder, so that notes are drawn as they should be without the
network; the reading page loads the same versions from cdn.jsdelivr.net. `tools/app/app.json` names both addresses.
They are unchanged copies of what those addresses serve (sizes and SHA-256 are in `app.json`).

| file | library | version | from | licence |
|---|---|---|---|---|
| `marked.min.js` | marked, a Markdown parser | 9.1.6 | https://cdn.jsdelivr.net/npm/marked@9.1.6/marked.min.js | MIT |
| `purify.min.js` | DOMPurify, an HTML sanitiser | 3.5.0 | https://cdn.jsdelivr.net/npm/dompurify@3.5.0/dist/purify.min.js | Apache License 2.0 or Mozilla Public License 2.0, at the user's choice |

The diagram library (mermaid) is not kept here: the app loads it from the network only when a page has a diagram.

## marked

The file's own header says: «marked v9.1.6 - a markdown parser. Copyright (c) 2011-2023, Christopher Jeffrey. (MIT
Licensed). https://github.com/markedjs/marked». The MIT licence:

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

The library's own licence file, with its full copyright lines (among them the notice of the Markdown reference
implementation it descends from), is at https://github.com/markedjs/marked/blob/v9.1.6/LICENSE.md.

## DOMPurify

The file's own first line says: «DOMPurify 3.5.0 | (c) Cure53 and other contributors | Released under the Apache
license 2.0 and Mozilla Public License 2.0 | github.com/cure53/DOMPurify/blob/3.5.0/LICENSE». It is used here under
the Apache License, Version 2.0:

Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with
the License. You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on
an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the
specific language governing permissions and limitations under the License.

The full texts of both licences, with the copyright notice, are in the library's repository, at the address its first
line names.

(These notes were written without the network. Before a release, compare them once with the two licence files named above.)
