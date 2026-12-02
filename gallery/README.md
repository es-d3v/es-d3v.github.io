# Photo gallery folders

Each home's page has a "View full gallery" button. It shows whatever photos are in these folders: there is no page to edit.

```
gallery/heritage/<category>/      photos of Heritage
gallery/crater/<category>/        photos of Crater
gallery/beans/<category>/         photos of Beans
gallery/shared/<category>/        the pool, the kitchen and the grounds: shown in all three galleries
```

Categories (folder names): `exterior`, `living`, `bedrooms`, `bathrooms`, `dining`, `outdoors`, `pool`.

## To add a photo
Open the folder on GitHub, choose **Add file → Upload files**, and commit. It appears on the site in a minute or two.

- Use JPG, PNG or WebP (not HEIC).
- Keep each file under about 500 KB and no wider than 2000 px. A photo straight from a phone or camera is 5 to 10 MB and will make the gallery slow.
- The file name is the caption: `03-veranda-at-night.jpg` shows as "Veranda at night". Photos are shown in file-name order, so the number in front sets the position. A camera name such as `IMG_2034.jpg` shows no caption.
- A gallery shows at most 100 photos: the home's own first, then the shared ones.

## To remove a photo
Open the photo on GitHub and choose **Delete file** (the bin icon), then commit. Its small copy in the home's `_thumbs` folder (named `<category>--<same name>`) can be deleted too, but leaving it does no harm.

## `_thumbs` and `index.json`
`_thumbs/` holds small copies used in the grid, for the first set of photos, named `<category>--<photo name>`. A photo without one still works. `index.json` is a saved list used only when GitHub cannot be asked for the folder contents.
