import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const nodeRequire = createRequire(__filename);

const sourceDir = path.resolve(__dirname, "src");
const webappRoot = path.resolve(__dirname, "..");

const nodeModulesRoot =
  [
    path.resolve(__dirname, "node_modules"),
    path.resolve(__dirname, "..", "..", "node_modules"),
  ].find((candidate) => fs.existsSync(candidate)) ??
  path.resolve(__dirname, "node_modules");

const sourceAliases = fs
  .readdirSync(sourceDir, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.name !== "packages" &&
      entry.name !== "fonts" &&
      !entry.name.startsWith("."),
  )
  .map((entry) => {
    const moduleName = entry.name.replace(/\.[^.]+$/, "");
    const boundary = entry.isDirectory() ? "(?=/|$)" : "(?=[.-]|$)";
    return {
      find: new RegExp(`^${moduleName}${boundary}`),
      replacement: path.resolve(sourceDir, entry.name),
    };
  });

const nodePolyfillAliases = Object.entries({
  crypto: "crypto-browserify",
  stream: "stream-browserify",
  buffer: "buffer/",
  events: "events/",
  string_decoder: "string_decoder/",
  process: "process/browser.js",
}).map(([builtin, polyfill]) => ({
  find: new RegExp(`^${builtin}$`),
  replacement: nodeRequire.resolve(polyfill),
}));

function highlightThemeCssUrls(): Plugin {
  return {
    name: "highlight-theme-css-urls",
    apply: "build",
    enforce: "pre",
    resolveId(source) {
      const match = /^highlight\.js\/styles\/(.+)\.css$/.exec(source);
      return match ? `\0highlight-theme:${match[1]}` : null;
    },
    load(id) {
      const match = /^highlight-theme:(.+)$/.exec(id.replace(/^\0/, ""));
      if (!match) {
        return null;
      }
      const highlightDir = path.dirname(
        nodeRequire.resolve("highlight.js/package.json"),
      );
      const file = path.join(highlightDir, "styles", `${match[1]}.css`);
      const referenceId = this.emitFile({
        type: "asset",
        name: path.basename(file),
        source: fs.readFileSync(file),
      });
      return `export default import.meta.ROLLUP_FILE_URL_${referenceId};`;
    },
  };
}

function componentsSourceCss(): Plugin {
  const emptyModule = "\0components-source-css";
  return {
    name: "components-source-css",
    enforce: "pre",
    resolveId(source) {
      return source === "@mattermost/components/dist/index.esm.css"
        ? emptyModule
        : null;
    },
    load(id) {
      return id === emptyModule ? "" : null;
    },
  };
}

function prodRootHtml(): Plugin {
  return {
    name: "prod-root-html",
    apply: "build",
    enforce: "pre",
    load(id) {
      if (path.resolve(id) !== path.resolve(__dirname, "root.html")) {
        return null;
      }
      return fs
        .readFileSync(id, "utf8")
        .replace(
          "<!-- @initial-loading-screen -->",
          fs.readFileSync(
            path.join(
              sourceDir,
              "components/initial_loading_screen/initial_loading_screen_template.html",
            ),
            "utf8",
          ),
        )
        .replace(
          "<!-- @no-script -->",
          fs.readFileSync(
            path.join(
              sourceDir,
              "components/no_script/no_script_template.html",
            ),
            "utf8",
          ),
        );
    },
  };
}

function i18nTranslationUrls(): Plugin {
  const virtualPrefix = "\0i18n-url:";
  return {
    name: "i18n-translation-urls",
    apply: "build",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer || !source.endsWith(".json")) {
        return null;
      }
      const resolved = path.resolve(path.dirname(importer), source);
      if (!resolved.includes("/src/i18n/") || !fs.existsSync(resolved)) {
        return null;
      }
      return virtualPrefix + path.basename(resolved).replace(/\.json$/, "");
    },
    load(id) {
      if (!id.startsWith(virtualPrefix)) {
        return null;
      }
      const fileName = `${id.slice(virtualPrefix.length)}.json`;
      this.emitFile({
        type: "asset",
        fileName: `i18n/${fileName}`,
        source: fs.readFileSync(path.resolve(sourceDir, "i18n", fileName)),
      });
      return `export default ${JSON.stringify(`/static/i18n/${fileName}`)};`;
    },
  };
}

const processShimLines = [
  "window.process = {",
  "  env: {},",
  "  browser: true,",
  '  version: "",',
  "  nextTick: function (fn) {",
  "    queueMicrotask(fn);",
  "  },",
  "};",
];

const staticCopies: Array<[string, string]> = [
  ["src/images/emoji", "emoji"],
  ["src/images/img_trans.gif", "images/img_trans.gif"],
  ["src/images/logo-email.png", "images/logo-email.png"],
  ["src/images/favicon", "images/favicon"],
  ["src/images/appIcons.png", "images/appIcons.png"],
  ["src/images/browser-icons", "images/browser-icons"],
  ["src/images/cloud", "images"],
  [
    "src/images/welcome_illustration_new.png",
    "images/welcome_illustration_new.png",
  ],
  ["src/images/logo_email_blue.png", "images/logo_email_blue.png"],
  ["src/images/logo_email_dark.png", "images/logo_email_dark.png"],
  ["src/images/logo_email_gray.png", "images/logo_email_gray.png"],
  ["src/images/license_illustration.png", "images/license_illustration.png"],
  [
    "src/images/forgot_password_illustration.png",
    "images/forgot_password_illustration.png",
  ],
  ["src/images/invite_illustration.png", "images/invite_illustration.png"],
  ["src/images/channel_icon.png", "images/channel_icon.png"],
  ["src/images/c_avatar.png", "images/c_avatar.png"],
  ["src/images/c_download.png", "images/c_download.png"],
  ["src/images/c_socket.png", "images/c_socket.png"],
  [
    "src/images/admin-onboarding-background.jpg",
    "images/admin-onboarding-background.jpg",
  ],
  ["src/images/logo.svg", "images/logo.svg"],
  ["src/images/alert.svg", "images/alert.svg"],
  ["src/images/cloud-laptop.png", "images/cloud-laptop.png"],
  ["src/images/cloud-laptop-error.png", "images/cloud-laptop-error.png"],
  ["src/images/cloud-laptop-warning.png", "images/cloud-laptop-warning.png"],
  [
    "src/images/cloud-upgrade-person-hand-to-face.png",
    "images/cloud-upgrade-person-hand-to-face.png",
  ],
  ["src/images/payment_processing.png", "images/payment_processing.png"],
  ["src/images/purchase_alert.png", "images/purchase_alert.png"],
  ...[
    "Metropolis-SemiBold.woff",
    "open-sans-v18-vietnamese_latin-ext_latin_greek-ext_greek_cyrillic-ext_cyrillic-regular.woff2",
    "open-sans-v18-vietnamese_latin-ext_latin_greek-ext_greek_cyrillic-ext_cyrillic-regular.woff",
    "open-sans-v18-vietnamese_latin-ext_latin_greek-ext_greek_cyrillic-ext_cyrillic-600.woff2",
    "open-sans-v18-vietnamese_latin-ext_latin_greek-ext_greek_cyrillic-ext_cyrillic-600.woff",
  ].map((font): [string, string] => [`src/fonts/${font}`, `fonts/${font}`]),
];

function staticProdFiles(): Plugin {
  let outDir = "";
  return {
    name: "static-prod-files",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      fs.writeFileSync(
        path.join(outDir, "process-shim.js"),
        `${processShimLines.join("\n")}\n`,
      );
      for (const [from, to] of staticCopies) {
        fs.cpSync(path.resolve(__dirname, from), path.join(outDir, to), {
          recursive: true,
        });
      }
      try {
        const pdfjsDir = path.dirname(
          nodeRequire.resolve("pdfjs-dist/package.json"),
        );
        fs.cpSync(path.join(pdfjsDir, "cmaps"), path.join(outDir, "cmaps"), {
          recursive: true,
        });
      } catch {}
    },
  };
}

export default defineConfig(({ command }) => {
  const isBuild = command === "build";

  return {
    base: "/static/",
    publicDir: false,
    plugins: [
      react({ jsxRuntime: "classic" }),
      prodRootHtml(),
      componentsSourceCss(),
      i18nTranslationUrls(),
      staticProdFiles(),
      highlightThemeCssUrls(),
    ],
    define: {
      global: "globalThis",
      "process.env.PUBLIC_PATH": JSON.stringify("/static/"),
      "process.env.NODE_ENV": JSON.stringify(
        isBuild ? "production" : "development",
      ),
      REMOTE_CONTAINERS: "{}",
      __webpack_public_path__: "window.__webpack_public_path__",
      ...(isBuild
        ? {
            "process.env": '{"NODE_ENV":"production"}',
            process: "globalThis.process",
          }
        : {}),
    },
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: [
        {
          find: /^@mattermost\/client$/,
          replacement: path.resolve(webappRoot, "platform/client/src/index.ts"),
        },
        {
          find: /^@mattermost\/client\/lib\//,
          replacement: path.resolve(webappRoot, "platform/client/src") + "/",
        },
        {
          find: /^@mattermost\/components$/,
          replacement: path.resolve(
            webappRoot,
            "platform/components/src/index.tsx",
          ),
        },
        {
          find: /^@mattermost\/(types|shared)\//,
          replacement: path.resolve(webappRoot, "platform") + "/$1/src/",
        },
        {
          find: /^mattermost-redux\/test(?=\/|$)/,
          replacement: path.resolve(
            sourceDir,
            "packages/mattermost-redux/test",
          ),
        },
        {
          find: /^mattermost-redux(?=\/|$)/,
          replacement: path.resolve(sourceDir, "packages/mattermost-redux/src"),
        },
        {
          find: /^@mui\/styled-engine$/,
          replacement: nodeRequire.resolve("@mui/styled-engine-sc"),
        },
        ...nodePolyfillAliases,
        {
          find: /^~/,
          replacement: `${nodeModulesRoot}/`,
        },
        ...sourceAliases,
      ],
    },
    css: {
      preprocessorOptions: {
        scss: {
          loadPaths: [
            path.resolve(sourceDir, "sass"),
            sourceDir,
            nodeModulesRoot,
            path.dirname(nodeModulesRoot),
            ...(fs.existsSync(path.resolve(webappRoot, "node_modules"))
              ? [path.resolve(webappRoot, "node_modules")]
              : []),
          ],
          quietDeps: true,
          silenceDeprecations: [
            "import",
            "global-builtin",
            "color-functions",
            "mixed-decls",
          ],
        },
      },
    },
    esbuild: {
      tsconfigRaw: {
        compilerOptions: {
          jsx: "react",
        },
      },
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      sourcemap: true,
      rollupOptions: {
        input: {
          root: path.resolve(__dirname, "root.html"),
        },
        treeshake: {
          moduleSideEffects: "no-external",
        },
      },
    },
  };
});

