# Pre-Launch Checklist

## Product

- [ ] Core export flow works on real Figma design files
- [ ] `Save as SVG` exports valid SVG from the current selection
- [ ] `Save as PNG` exports valid PNG from the current selection
- [ ] Right-click behavior does not duplicate menus
- [ ] Hover behavior feels native enough in Figma menus
- [ ] Empty or unsupported states are readable and short
- [ ] Popup copy contains no technical implementation terms

## QA

- [ ] Test on at least 3 real Figma files
- [ ] Test nested layers, frames, groups, components, and vector layers
- [ ] Test both dark and light Figma UI themes
- [ ] Test repeated export actions in the same session
- [ ] Test after tab reload
- [ ] Test after browser restart
- [ ] Test filename patterns and PNG scale settings
- [ ] Test localized popup in all supported languages
- [ ] Test on Chrome stable

## Visual

- [ ] Check action icon at 16px in the browser toolbar
- [ ] Check active green dot does not overpower the icon
- [ ] Check popup spacing, typography, and topbar alignment
- [ ] Check menu rows align well with native Figma items
- [ ] Capture clean store screenshots without debug UI

## Store Assets

- [ ] Final icon set exported and verified
- [ ] At least 1 menu screenshot prepared
- [ ] At least 1 popup screenshot prepared
- [ ] Promotional images exported in store-safe sizes
- [ ] Short description finalized
- [ ] Full description finalized

## Packaging

- [ ] `version` is `1.0.0` in `package.json`
- [ ] `version` is `1.0.0` in Chrome manifest
- [ ] `version` is `1.0.0` in Firefox manifest
- [ ] `npm run build`
- [ ] `npm run build:firefox`
- [ ] `dist/` loads correctly in Chrome
- [ ] `dist-firefox/` loads correctly in Firefox

## Launch

- [ ] Chrome Web Store draft created
- [ ] Final listing text pasted into store form
- [ ] Screenshots uploaded in final order
- [ ] Privacy section reviewed
- [ ] Support email and homepage confirmed
