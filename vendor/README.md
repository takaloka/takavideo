Bundled locally for offline export. MIT notices in this directory.
Rebuild with mp4-muxer@5.2.2, webm-muxer@5.1.4 and esbuild@0.28.2 installed.

    echo 'export * as mp4 from "mp4-muxer";export * as webm from "webm-muxer"' | npx esbuild --bundle --minify --format=iife --global-name=StudioMux --outfile=vendor/mux.js

The proxy worker uses the unchanged mediabunny@1.66.8 dist/bundles/mediabunny.min.mjs.
MPL 2.0. Source and notices: https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz
