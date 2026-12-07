# Industry developer preview publishing

Insurance, healthcare and retail are independent MIT-licensed Node.js 22+ packages. They are experimental, not production compliance or decision-making systems.

Before publishing, verify the package name and version on npm, configure npm trusted publishing for this repository and the workflow filename `publish-industry-preview.yml`, and confirm the package is eligible for trusted publishing. For a first publication, follow npm's initial package setup requirements if a trusted publisher cannot yet be configured.

Run the Industry preview packages workflow on main with publish disabled first. Review all tests and isolated consumer import checks. Then dispatch with the desired package and publish enabled. The workflow publishes the validated tarball using the preview dist-tag, not latest. Repeat independently for each package.

After a successful publication, verify the registry version, provenance and installation using `npm install @pagesignal/insurance@preview` (or healthcare or retail). Do not announce registry availability until verified. Never reuse an already published version; increment it through a reviewed PR if needed.

Existing core and agent publishing workflows are unchanged.
