# Third-party cookie alert (idea for later)

Status: not built in v4. Kept as a note for future consideration.

## The idea

When a browser blocks third-party cookies, YouTube chat inside Holodex cannot
log you in. Instead of leaving people to find the FAQ, detect the problem and
show a dismissible alert that opens a dialog explaining the fix.

v4 currently explains this only in the About page FAQ
(`about.faqExtra.ytchat*` and `about.faq.ytchatContent`).

## How the Vue app did it

The component is `legacy/src/components/common/3PCookieDetect.vue`. I found no
place in `legacy/` that imports it, so check whether it ever shipped before
relying on it.

- A hidden iframe loaded `https://ricecakess.github.io/Holodex/3pcookie2.html`,
  which replied by `postMessage` with `MM:3PCsupported` or
  `MM:3PCunsupported`.
- A successful result was remembered for a week, so the test did not run on
  every visit.
- "Never Show Alert Again" turned the test off for good.
- The dialog linked to guides:
  [English](https://akohubteam.medium.com/how-to-enable-third-party-cookies-on-your-browsers-f9a8143b8cc5),
  [Chinese](https://support.mozilla.org/zh-CN/kb/Firefox%20%E7%9A%84%E8%B7%9F%E8%B8%AA%E4%BF%9D%E6%8A%A4%E5%92%8C%E7%AC%AC%E4%B8%89%E6%96%B9%20Cookie),
  [Japanese](https://help.talend.com/r/shQsvBn3CEOBmBTtOP7vcg/qDx2O9S7Pz~W5_x~IO1Sgw).

## Original English copy

Removed from `src/locales/en/ui.yml`, where it sat under `component`. Other
locale files still had translations under `component.thirdpartycookie` when this
was written, but a Crowdin sync may remove them.

```yaml
thirdpartycookie:
  explanation: >-
    Because of how your internet browser works, some browsers with strict
    <b>Third Party Cookie</b> policies, or those blocking
    <kbd>YouTube.com</kbd> cookies may find it difficult to log into / use
    Youtube chat. <br /><br /> You can fix this by whitelisting
    <kbd>Youtube.com</kbd> in Third Party Cookie blockers, or decreasing your
    cookie security / privacy level for <kbd>Holodex.net</kbd>. <br /><br />
    We included some websites that provide more information on how to do this.
  dialogTitle: Using Youtube Chat on Holodex
  alertText: >-
    Your browser privacy setting is making it impossible to log-in to Youtube
    chat. Click here for more info
  neverShowAgain: Never Show Alert Again
```

## Before reusing it

- Check that the test page and the guide links still work, and that the test
  still gives a correct answer in current browsers.
- `RichText` drops `<kbd>` tags and keeps only their text.
- Tidy the copy: "YouTube" capitals, "log in" rather than "log-in".
