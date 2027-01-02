# One chain of steps for undo, drafts and sharing

| | |
| --- | --- |
| Date | 2027-01-02 |
| Commit | `3cb6c73`, release 0.1.1, with kernel 0.2.1 (sharing) and 0.2.2 (undo) |
| For | [D004](../../designs/D004-command-model.md), [D010](../../designs/D010-document-model.md), [D012](../../designs/D012-storage.md), [D031](../../designs/D031-agents.md), [D032](../../designs/D032-sharing-history.md), [D033](../../designs/D033-realtime-collaboration.md) |
| Status | Frozen when published |

## The questions

1. Should CRDTs, data types that merge by themselves, carry shared editing? What does that mean for commands?
2. Is there a stack to build on, such as DeltaDB?
3. How can several agents, scripts and extensions work beside the user?
4. What does undo without a limit need, also past saving and opening a file?

## The answer

**Plumbline should keep one chain of steps for undo, history, drafts and sharing.**
A *step* is one change as data: who made it, for whom, on which version, what was asked, and each changed record before and after.

1. **No CRDT for the model.** The three we tried lost work or broke a rule in most test pairs, and said nothing. One may serve later for live typing in a long text.
2. **No stack to build on.** DeltaDB is closed and made for text. The open one that carried our data is not ready.
3. **A person's few unsent steps run again** on the newest version, with checks. Long work is merged. Commands stay plain data, and each step keeps its own beside the state.
4. **Agents work in a draft,** a copy beside the model. The user never waits.
5. **Every step can be kept,** for about a kilobyte. Undo then ends only where room does, and passes a reload, a save and an opening. A saved file holds no steps.

**Tried,** on generated models: merges, steps run again, two cores side by side, stored steps, the browser's database.
**Not tried:** the whole chain in the application, a relay of our own, real people, tablets.
**How sure:** very sure of 1, 2 and 5, sure of 4, fairly sure of 3, whose rates come from generated edits.

## How it was studied

Seven studies read sources and ran trials: stacks, sharing practice, agents, crdts, commands, undo practice, steps.
Two more, the *sharing check* and the *undo check*, ran the main claims again and decide here.
A name in brackets is the source of a number.

- **Sharing:** small buildings, and a house of 1,113 faces. The CRDTs got a record without geometry.
- **Undo:** ten sessions with 2,268 edits, up to 239 faces, and four new random ones. For times, models of 502 and 2,401 faces.
- **Computer:** four shared cores, Node 22, headless Chromium 159. Times are medians.

"Seen" says how we know: **M** tried here, **S** read in source code or the makers' files, **R** only read about, mostly in extracts of a search, not verified.

## CRDTs

| | Yjs 13.6.33 | Loro 1.21.4 | Automerge 3.6.0 |
| --- | --- | --- | --- |
| Size in the page | 22 KB | 837 KB | 987 KB |
| Starts under the page's security policy | Yes | Only in a worker | Only in a worker |
| 2,000 objects, compressed (JSON: 0.11 MB) | 0.13 MB | 0.29 MB | 0.15 MB |
| Load and read 20,000 (JSON: 21 ms) | 251 ms | 555 ms | 786 ms |

Size and speed do not decide (crdts, Node).
Two edits made at once do:

| 25 pairs of edits on one small record (crdts) | Right | Work gone, nobody told | A rule of D010 broken | Valid, but wrong |
| --- | --- | --- | --- | --- |
| Each of the three | 4 | 9 or 10 | 8 or 9 | 3 |
| One order, last writer wins | As Yjs | | | |
| One order, with D032's merge | 23, by merging or asking | 0 | 0 | 2 |

- **Examples.** Of two edits of one solid, one is lost. An object added to a group that the other deletes has no parent. A added to B, and B to A, close a loop.
- **Random edits.** In 1,000 rounds the CRDTs lost work unseen in 299 to 309 and broke a rule in 17. D032's merge did neither, and asked in 326 (sharing check). Eleven objects clash more than real models.
- **Undo.** Yjs brought a deleted object back without its place, which the other had changed (crdts).

**Why one order is better here.**
A CRDT must accept every change that arrives, because another copy may have accepted it already.
Our rules need somebody who can say "no, ask first".
In one order, one browser checks each shared version whole.

One silent case needs a row in D032's table: one side points a copy at another definition, and the other changes the old one.
The other cannot occur once the code follows [ADR-0043](../../decisions/0043-a-stretched-copy-is-edited-as-it-looks.md).

## Stacks

| Stack | What it is | Could we build on it? | What we take | Seen |
| --- | --- | --- | --- | --- |
| DeltaDB | Zed's record of every edit between Git commits, with its cause | No: [proprietary](https://github.com/zed-industries/delta-nix/blob/3d22abbef93c7dd817f63eebaa26e52bcb172966/README.md), for text, no library, not encrypted end to end | The cause stays with the change | R, license S |
| Automerge Repo 3, [Subduction](https://github.com/inkandswitch/subduction/blob/1fe0c605abf202cef446f78e73308fb0aa88e153/README.md), [Keyhive](https://github.com/inkandswitch/keyhive/blob/527c0fedb70363c1dc9697afbfe9b3d21ec0e782/README.md) | Sync, storage, keys, members | Not now. It carried our commits, but its new layers are not for production | Who acts, and for whom | M |
| [Jazz 2](https://github.com/garden-co/jazz/tree/0b434ca79c10fc5945c256f516790574980e6c17) | Tables, permissions, branches | No: trusts a server. It left CRDTs | Draft branches | S |
| [LiveStore](https://github.com/livestorejs/livestore/tree/a6eff90901e962eefae5f22ff9378f6ccf172116) | One ordered log of events | No: no encryption yet | Own events run again on top | S |
| [Lix](https://github.com/opral/lix/tree/2b9c2d361e2850c7796bfa1a68c73089c7a9828b) | Files and tables with branches | No: 12.6 MB | A branch for each agent | S |
| Yjs, Y-PartyServer | A CRDT and its relay | Only for text | Live text, later | S |
| Loro, its protocol | The same, encrypted | No: picks a winner | None | S |
| Hocuspocus, y-sweet, y/hub, Liveblocks | CRDT servers | No: they read content | None | S |
| tldraw sync, Replicache, Zero, ElectricSQL, InstantDB, Triplit, Convex, DXOS, Evolu, Ditto, p2panda, Multisynq, Cloudflare Artifacts | Other services for sync | No: license, a database of their own, no more releases, or a silent winner | One room, one order (tldraw) | S or R |

So the relay is our own, and cannot read what it passes on.
A small team fits Cloudflare's [free plan](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/docs/durable-objects/platform/pricing.mdx) (sharing check).

## What other products do

No product we found merges two edits of one exact solid and checks the result.

| Product | Two people change one solid | Undo after closing | Seen |
| --- | --- | --- | --- |
| Onshape | One after the other. In a sketch the last wins | No, but any state can be restored | R |
| Figma, no solids | The last wins, by property | Versions on the server | R |
| Revit, Fusion | One person borrows or reserves it | Fusion: no | R |
| SketchUp | In public beta, not documented | No | R |
| Shapr3D | Not possible | No. Users ask for it | R |
| [Demo with SolidCraft](https://github.com/precisit/collaborative-cad-demo/blob/7acbbfdecef4838bb92260612274386941d73fa8/src/cad/merger.js) | Both stay, are compared with what each maker saw, and it asks | – | S |
| Procreate Dreams | – | Yes, in the working file. A shared file holds no steps | R |
| Affinity | – | Yes, in the file, by choice, with a warning | R |
| [Vim](https://github.com/vim/vim/blob/18a4c263e9607c331f6617046d6fbbed49901640/runtime/doc/undo.txt) | – | Yes, in a second file. A renamed file loses it | M |

Saving an older copy made Vim overwrite the history.
So a file must be matched by document id, version and hash, and a mismatch must delete nothing.
Save must not write steps, or erased work travels.

## Running one's own steps again

When somebody was faster, a browser takes back its unsent steps, loads theirs, and runs its own again.
Five checks ask, for example, whether others moved the face, and whether their work is still there.

| 1,013 random pairs, flat faces, two people (sharing check) | Right | Silently wrong | Asked without need | Asked rightly |
| --- | --- | --- | --- | --- |
| Run again, as D004 writes commands | 855 | 158 | 0 | 0 |
| Run again, with the checks | 852 | 1, a fault of the test | 63 | 97 |
| D032's merge | 740 | 0 | 175 | 98 |

- **Speed.** 0.19 to 0.53 s at 1,113 faces, against 0.6 to 1.8 s for the merge (sharing check).
- **The merge can be wrong too.** With loose lines and faces beside the solids, D032's trial was silently wrong in 31 of 380 pairs (commands, another set). Without them it was wrong in 6, all with Make Unique.
- **For a few steps only.** With six a side on the same walls, 47 of 60 pairs asked.
- **State still travels.** Three browser engines gave Node's bits in all 120 pieces of work (commands), but on one Intel computer, and ids differ.

## Several agents

- **A draft is cheap.** In 400 pairs of edits, two cores on one kernel gave the same bits as each alone. A second copy of 200 definitions took 51 MB (sharing check).
- **It lands as one step,** merged where the user went on. The user's Undo passes over it; "Take back" removes it.
- **Without drafts, taking back often fails.** With three agents in the live model, a simulation with assumed rhythms let 98, 80, 21 or 1% of their turns be undone, when 0, 5, 20 or 50% of all edits touched the root definition (agents).
- **Work has a handle.** The agents' protocol [has no sessions any more](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/b01915d4bbce59b39f65a36a89282f40e72921a4/docs/specification/2026-07-28/changelog.mdx), so a connection does not show who calls (S).
- **Scripts and extensions need limits.** In Chromium one that filled the memory ended every sealed frame, and the page too if they shared a process. One that looped stopped the page in Firefox, WebKit and one Chromium (sharing check). So save first, and limit each run.
- **An engine of its own keeps the limits.** QuickJS, compiled to WebAssembly, ran in a worker without network (agents). It ended a script at 64 MB and a loop at its 200 ms deadline, and the page went on. It takes 199 KB, and 14 KB of code. A call and its answer took 0.02 to 0.04 ms, and plain calculation 17 to 18 times as long as in the browser's engine.

## Undo

**What a step costs,** on average:

| What is kept | Bytes for each step | From |
| --- | --- | --- |
| Changed records, before and after | 1.2 to 1.8 kB | undo check |
| The same, 50 steps packed | 0.4 kB in ten sessions, 0.64 kB in four random ones | steps, undo check |
| The whole changed definition | 6.2 kB | steps |

At an assumed 1,000 steps on 250 days, a year takes 300 to 450 MB in such small models, or 100 to 175 packed (undo check). For the Building model the estimate is 250 to 750 MB, packed (steps).

**Exact.** 2,477 versions (steps) and 1,440 more (undo check) were rebuilt both ways, equal in every number, id and order.
A second process did it for a whole document from the stored bytes alone.
Models with curves and parts read from STEP files came back equal too, and so did records saved by kernels 0.1.1, 0.1.4, 0.1.6 and 0.2.0 (undo check).

**Speed,** in Chromium, with triangles (steps, undo check):

| | 502 faces | 2,401 faces |
| --- | --- | --- |
| Make the difference, at each edit | 4 ms | 21 to 26 ms |
| Stored undo | 50 to 84 ms | 247 to 308 ms |
| The kernel's undo | 19 to 46 ms | 59 to 62 ms |

Going back over 200 changes of one definition, without loading it, takes 48 ms and 0.3 s (steps; Node, twice the time for 100).
Storing a step, safe on disk, takes 1 ms (steps).
In memory the last saved form of a definition takes 8.7 MB at 2,401 faces (undo check).

**The kernel's own undo** differs in one known case: a loose line that ends inside a hole of a face.
It left six records changed, and the next older step was refused.
In 445 other steps it was exact (undo check).
So its result must be compared with the step.

**Ids.** After going back and starting again with the same writer name, 530 of 773 new ids had been used before.
With a new name, none (undo check).

**Storage in the browser** (undo check, Chromium):

- Killed 24 times while writing, it lost no confirmed step.
- Two tabs lost half of each other's steps in each of 12 runs, unless every write checked the head. In 3 runs the chain was broken as well. In the others it looked whole.
- The room of deleted Blobs came back after 10 to 30 s. That of byte arrays, as steps would be stored, had not after 30 s. So make room early.
- An open older page kept a newer release from opening the database.

## What earlier designs must keep open

| Design | What | Why | How sure |
| --- | --- | --- | --- |
| D004 | A step holds time, values, for whom, and its difference, made inside the job. Undo trusts it. The limit of 48 is for memory | The kernel's undo can differ | Very |
| D004 | Undo of a batch is refused if others changed the same definition inside it | Else it removes their work | Very, by reading |
| D004 | A command that places a thing on a face can name it | Shows a lamp on a wall that others lowered | Fairly |
| D010 | Each loaded kernel has a writer name of its own, and the cores on it share its count. No code assumes one newest version | Else ids clash. Drafts, merges | Very |
| D010 | A label returns only with equal records. A file's counts once its hash matches | The known case, altered files | Very |
| D010 | A divided face answers with all its pieces | The id stays on one | Very |
| ADR-0043 | Corners that an edit in a stretched copy did not move return bit for bit | Else the merge asked, in 6 of 12 pairs | Fairly: not tried |
| D011 | Hashes cover the record and its parents. Numbers keep −0, tables their order | A step fits one exact version | Very |
| D012 | A chain of steps with several heads. A page closes its database for a newer release | Undo after a reload, drafts | Very |
| D029, D031 | The host says who calls. Work has a handle | As above | Very |
| D032, D033 | "Edits are never run again" holds for the shared history only | One check stops a push made twice | Very |
| D016, D020 | Tags merge one by one. A scene's place is a text key | Else a tag is lost | Fairly |

## Where our first results were wrong

- **"Commands must list what they read."** A row in D032's table catches the silent case, and the list misses the lamp.
- **"A script that fills the memory ends only its own frame."** The other sealed frames ended too.
- **"The kernel's undo is exact."** Not in the known case.
- **D033's measure.** It took the same edits in sequence as right. That was wrong in 199 of 2,484 pairs (commands).

## Not known

- How often real teams clash, and what questions they accept.
- Firefox and Safari for undo, ARM processors, two cores in a browser.
- Steps run again on curved faces, three people, a week offline.
- A power cut, a full disk, a kernel that changes its records, batches with two actors.

## Sources

The links above lead to files that were read, and so does [Omniverse's live layer](https://github.com/NVIDIA-Omniverse/ovlive/blob/45670cc059d58170dab5d5025b94a999017dc513/client/docs/ovlive-design.md).
Only extracts seen: [Procreate Dreams](https://help.procreate.com/articles/dxxgnk-managing-undo-history), [Word's files that kept erased text](https://jeffpar.github.io/kbarchive/kb/190/Q190733), [PDF files that keep earlier versions](https://eclecticlight.co/2026/12/29/pdfs-versions-redaction-and-inadvertent-disclosure/), papers on [Eg-walker](https://arxiv.org/abs/2409.14252) and [undo in shared editing](https://arxiv.org/abs/2404.11308).

## Scripts

| In `evidence/` | Shows |
| --- | --- |
| `sharing/written.mjs` | 25 pairs with D032's table |
| `sharing/random.mjs`, `random-shapes.mjs` | Random pairs. `rtable.mjs` counts them, in the row `effect` with all checks |
| `sharing/twocores.mjs` | Two cores side by side |
| `sharing/stretch2.mjs` | A merge with a stretched copy |
| `undo/play-hand.mjs`, then `way.mjs` | A session, and its stored steps |
| `undo/hanging.mjs` | Where the kernel's undo differs |
| `undo/store.mjs` | Storage in the browser |
| `results/` | Some results |

Run them with Node 22, at commit `3cb6c73` with its packages:

```sh
export PLUMBLINE=/path/to/checkout
cd evidence/sharing
node random.mjs 20 7 ../app/pairs.json
node rtable.mjs ../app/pairs.json
```

The scripts make the folder `evidence/app/`.
Remove it afterwards, and never commit it.
Scripts that fill the memory are kept back.
