#!/bin/bash
# ===========================================================================
# build.sh
# ===========================================================================
#
# Builds the extension into dist/ as a loadable unpacked extension.
# Documented in build.MD.

set -euo pipefail

cd "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.."

SRC_DIR="src"
DIST_DIR="build/dist"
BIN="node_modules/.bin"

STRIP_JS="build/strip-template-css-comments.cjs"

TOOLS=(
    "terser:5.49.0:terser"
    "csso-cli:4.0.2:csso"
    "html-minifier-terser:7.2.0:html-minifier-terser"
)

echo "Checking dependencies..."

if ! command -v npm &> /dev/null; then
    echo "Error: npm is not installed. Please install Node.js." >&2
    exit 1
fi

generate_package_json() {
    node -e '
        const fs = require("fs");
        const devDependencies = {};
        for (const spec of process.argv.slice(1)) {
            const [pkg, version] = spec.split(":");
            devDependencies[pkg] = version;
        }
        fs.writeFileSync("package.json", JSON.stringify({
            name: "pitchan",
            version: "1.0.0",
            private: true,
            description: "Build tooling for the Pitchan browser extension.",
            scripts: { build: "./build/build.sh" },
            devDependencies
        }, null, 2) + "\n");
    ' "${TOOLS[@]}"
}

if [ ! -f package.json ]; then
    echo "No package.json found - generating one..."
    generate_package_json
fi

undeclared=()
for tool in "${TOOLS[@]}"; do
    IFS=':' read -r pkg version _ <<< "$tool"
    if ! node -e '
        const pkgJson = require("./package.json");
        process.exit((pkgJson.devDependencies || {})[process.argv[1]] ? 0 : 1);
    ' "$pkg" 2> /dev/null; then
        undeclared+=("$pkg@$version")
    fi
done

if [ ${#undeclared[@]} -gt 0 ]; then
    echo "Adding missing build tools to package.json: ${undeclared[*]}"
    npm install --save-dev --save-exact "${undeclared[@]}"
fi

if ! npm ls --depth=0 &> /dev/null; then
    echo "Installing build tools..."
    if [ -f package-lock.json ]; then
        npm ci || npm install
    else
        npm install
    fi
fi

for tool in "${TOOLS[@]}"; do
    IFS=':' read -r pkg _ binary <<< "$tool"
    if [ ! -x "$BIN/$binary" ]; then
        echo "Error: '$binary' (from $pkg) is still missing from $BIN." >&2
        echo "Try removing node_modules and package-lock.json, then rerun." >&2
        exit 1
    fi
done

echo "Cleaning old build..."
rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

echo "Building extension..."

minify_json() {
    node -e '
        const fs = require("fs");
        const [src, out] = process.argv.slice(1);
        fs.writeFileSync(out, JSON.stringify(JSON.parse(fs.readFileSync(src, "utf8"))));
    ' "$1" "$2"
}

file_count=0

while IFS= read -r -d '' src_file; do
    rel_path="${src_file#"$SRC_DIR"/}"
    out_file="$DIST_DIR/$rel_path"
    mkdir -p "$(dirname "$out_file")"

    case "$src_file" in
        *.js)
            node "$STRIP_JS" "$src_file" "$out_file"
            ;;
        *.css)
            "$BIN/csso" "$src_file" -o "$out_file" --comments none
            ;;
        *.html)
            "$BIN/html-minifier-terser" "$src_file" -o "$out_file" \
                --collapse-whitespace \
                --remove-comments \
                --remove-redundant-attributes \
                --minify-css '{"level":{"1":{"specialComments":0}}}'
            ;;
        *.json)
            minify_json "$src_file" "$out_file"
            ;;
        *.md|*.MD)
            continue
            ;;
        *)
            cp "$src_file" "$out_file"
            ;;
    esac

    echo "  $rel_path"
    file_count=$((file_count + 1))
done < <(find "$SRC_DIR" -type f -print0 | sort -z)

echo "Verifying output..."

while IFS= read -r -d '' src_file; do
    case "$src_file" in *.md|*.MD) continue ;; esac

    out_file="$DIST_DIR/${src_file#"$SRC_DIR"/}"
    if [ ! -s "$out_file" ]; then
        echo "Error: $out_file is missing or empty." >&2
        exit 1
    fi
done < <(find "$SRC_DIR" -type f -print0)

node -e '
    const fs = require("fs");
    const path = require("path");
    const { minify } = require("terser");

    const dist = process.argv[1];

    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : [full];
    });

    (async () => {
        const offenders = [];

        for (const file of walk(dist)) {
            const ext = path.extname(file);
            if (![".js", ".css", ".html"].includes(ext)) continue;
            const code = fs.readFileSync(file, "utf8");

            if (ext === ".js") {
                const opts = { compress: false, mangle: false };
                const kept = await minify(code, { ...opts, format: { comments: "all" } });
                const bare = await minify(code, { ...opts, format: { comments: false } });
                if (kept.code !== bare.code || code.includes("/*")) offenders.push(file);
                continue;
            }

            const stripped = code.replace(/"(?:[^"\\]|\\.)*"|'"'"'(?:[^'"'"'\\]|\\.)*'"'"'/g, "");
            if (ext === ".css" && stripped.includes("/*")) offenders.push(file);
            if (ext === ".html" && (stripped.includes("<!--") || stripped.includes("/*"))) offenders.push(file);
        }

        if (offenders.length) {
            console.error(`Error: comments survived minification in: ${offenders.join(", ")}`);
            process.exit(1);
        }
    })();
' "$DIST_DIR"

node -e '
    const fs = require("fs");
    const dist = process.argv[1];
    const manifest = JSON.parse(fs.readFileSync(`${dist}/manifest.json`, "utf8"));

    const referenced = [
        ...(manifest.content_scripts || []).flatMap(cs => [...(cs.js || []), ...(cs.css || [])]),
        ...(manifest.action?.default_popup ? [manifest.action.default_popup] : []),
        ...Object.values(manifest.icons || {})
    ];

    const missing = referenced.filter(f => !fs.existsSync(`${dist}/${f}`));
    if (missing.length) {
        console.error(`Error: manifest references missing files: ${missing.join(", ")}`);
        process.exit(1);
    }
' "$DIST_DIR"

node -e '
    const fs = require("fs");
    const path = require("path");

    const dist = process.argv[1];

    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : [full];
    });

    const value = "(?:\"([^\"]*)\"|\x27([^\x27]*)\x27|([^\\s>]+))";
    const tags = [
        new RegExp("<script\\b[^>]*?\\ssrc\\s*=\\s*" + value, "gi"),
        new RegExp("<link\\b[^>]*?\\shref\\s*=\\s*" + value, "gi")
    ];

    const missing = [];

    for (const page of walk(dist).filter(file => file.endsWith(".html"))) {
        const html = fs.readFileSync(page, "utf8");
        for (const tag of tags) {
            for (const match of html.matchAll(tag)) {
                const ref = (match[1] ?? match[2] ?? match[3]).split(/[?#]/)[0];
                if (!ref || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)) continue;
                const target = ref.startsWith("/")
                    ? path.join(dist, ref)
                    : path.resolve(path.dirname(page), ref);
                if (!fs.existsSync(target)) missing.push(`${path.relative(dist, page)} -> ${ref}`);
            }
        }
    }

    if (missing.length) {
        console.error(`Error: pages reference missing files: ${missing.join(", ")}`);
        process.exit(1);
    }
' "$DIST_DIR"

total_bytes() {
    find "$1" -type f -exec cat {} + | wc -c
}

src_size=$(total_bytes "$SRC_DIR")
dist_size=$(total_bytes "$DIST_DIR")
saved=$(( 100 - dist_size * 100 / src_size ))

echo "----------------------------------------------------"
echo "Build complete: $file_count files, $src_size -> $dist_size bytes (-${saved}%)"
echo "Load '$DIST_DIR' as an Unpacked Extension."
echo "----------------------------------------------------"
