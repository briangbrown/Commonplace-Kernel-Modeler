# Privacy

Where Plumbline keeps your work, and what leaves your device.

> **Your work stays on your device unless you choose to send it.**
>
> - Plumbline has no accounts, no analytics and no tracking.
> - Your documents are kept in this browser, not encrypted. Anyone who uses this browser profile can open them.
> - "Erase this browser's data" removes them.
> - The hosting service sees requests for the application's files, never your models.
> - A feature that sends anything stays off until you turn it on, and says where it sends.

Today Plumbline has no feature that sends anything.

## What this browser keeps

| Kept | Until |
| --- | --- |
| The model you worked on last, when it was saved, its size, and two marks that tell one saved state from another | The next change replaces it |
| The previous copy: the model that New, Open or a choice of yours replaced last, when it was saved, and what replaced it | The next one that is replaced |
| Your unit and your theme | You change them |

Plumbline sets no cookies.
The data is not encrypted, because a key kept beside it would protect nothing, and a forgotten password would lose the work.
On a computer that you share, use a browser profile of your own, or erase the data when you are done.
The browser itself may clear the data, for example when the disk is full, so save what matters as a file.

## What you can send

Plumbline makes these files only when you ask, and your browser puts them where it puts downloads.
They leave your device when you send them, or when that folder is copied to another place.

| File | Holds | Leaves out |
| --- | --- | --- |
| A saved model | The whole model, the names of its groups, colors, unit, the build of Plumbline and the kernel that saved it, and ids that tie copies together. Traces of erased faces and lines can remain. | The steps that led to it, the time, and who made it |
| STEP | The shapes, and the time of the export | Names and colors |
| STL | The shapes | Names and colors |
| Flat pattern, PDF | The outlines of the faces, and the name of a group if you export that group | The rest of the model |
| Picture, PNG | What the view shows | The model behind it |

## Erasing it

"Erase this browser's data" stands under the tools, at the left.
It first names the models that may exist only in this browser, and offers to save each as a file.
Then it asks once more, and removes everything that this address keeps in this browser profile.
Plumbline cannot bring it back.
The browser may keep traces in its own files for a while, which someone with access to the disk could read.
Where that matters, use a browser profile of your own, or a private window, whose models are gone when you close it.

- **Open tabs** still show their models, so close them before someone else uses the browser. They store nothing until you choose "Keep this model here" in one of them.
- **Files** that you saved stay where they are.
- **Other addresses** keep their own data, such as the [earlier versions](../../../README.md#versions) of Plumbline. Erase theirs with the browser's own settings.

## What others can see

The hosting service gets what every website gets: your network address, the kind of browser and the files it asks for.
One of these files says which version is the newest.
The application asks for it when it starts, and when you come back to an open tab, at most once in ten minutes.
It also asks when you choose to reload for an update, and when a file cannot be checked before it opens.
It sends nothing of yours with the request.
A link to another site, such as the one that brought you to this page, tells that site nothing about your model or about the page you came from.

## What stands behind the promise

It is a rule of the project, [ADR-0014](../../decisions/0014-work-stays-on-the-device.md), and holds for every release.
The application's [security policy](../../architecture/README.md#content-security-policy) lets it fetch data only from its own address.
If you find that it does not keep the promise, please [report it in private](../../../SECURITY.md).
