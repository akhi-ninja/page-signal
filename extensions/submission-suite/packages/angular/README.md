# @pagesignal/submission-angular

Standalone Angular 21 component compiled in partial mode. Import `SubmissionReviewComponent` from `@pagesignal/submission-angular` in the parent component's `imports` array. Create a `ReviewSession` using `new ReviewSession(await importDocuments(Array.from(files)))` with the review and submission SDKs.

```html
<ps-submission-review
  [session]="session" [reviewer]="reviewer" [version]="version"
  (reviewChange)="update($event)"
  (reviewError)="showError($event)"
  (reviewExport)="save($event)" />
```

The optional `version` input refreshes evidence after an external edit. Pass the latest snapshot version. Outputs carry a snapshot, Error, and reviewed JSON object respectively. The host handles persistence and delivery. **Export JSON** requires signoff and a `(reviewExport)` binding or an active programmatic subscription.

For optional styling, add `@import '@pagesignal/submission-ui/style.css';` to your global stylesheet. Use the Angular linker in the consuming build. DOM initialization runs after client rendering.
