import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

const entrypoint = new URL("../deploy/render/entrypoint.sh", import.meta.url);

function runEntrypoint(backend, storageKey) {
  const root = mkdtempSync(join(tmpdir(), "mds01-render-entrypoint-test-"));
  const bin = join(root, "bin");
  const log = join(root, "python.log");
  mkdirSync(bin);
  const python = join(bin, "python");
  writeFileSync(
    python,
    "#!/bin/sh\nif [ \"${1:-}\" = \"-c\" ]; then printf generated-ephemeral-key; exit 0; fi\nprintf 'BACKEND=%s\\nKEY=%s\\nARGS=%s\\n' \"$MDS01_OBJECT_STORAGE_BACKEND\" \"${MDS01_STORAGE_KEY-}\" \"$*\" >> \"$RENDER_TEST_LOG\"\n",
    { mode: 0o700 },
  );
  chmodSync(python, 0o700);

  const env = {
    ...process.env,
    PATH: [bin, process.env.PATH ?? ""].join(delimiter),
    CORS_ORIGINS: "https://frontend.example.test",
    MDS01_OBJECT_STORAGE_BACKEND: backend,
    PORT: "10000",
    RENDER_TEST_LOG: log,
  };
  if (storageKey === undefined) delete env.MDS01_STORAGE_KEY;
  else env.MDS01_STORAGE_KEY = storageKey;

  try {
    const result = spawnSync("/bin/sh", [entrypoint.pathname], {
      cwd: new URL("..", import.meta.url),
      env,
      encoding: "utf8",
    });
    return {
      ...result,
      log: existsSync(log) ? readFileSync(log, "utf8") : "",
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("S3 mode is normalized before the stable-key guard", () => {
  for (const backend of ["S3", " s3 "]) {
    const result = runEntrypoint(backend, undefined);
    assert.notEqual(result.status, 0, backend);
    assert.match(result.stderr, /MDS01_STORAGE_KEY is required/);
    assert.equal(result.log, "");
  }
});

test("invalid storage backend fails before startup", () => {
  const result = runEntrypoint("s3-compatible", undefined);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /MDS01_OBJECT_STORAGE_BACKEND must be filesystem or s3/);
  assert.equal(result.log, "");
});

test("normalized filesystem mode keeps the ephemeral-key local demo path", () => {
  const result = runEntrypoint(" FILESYSTEM ", undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /generated an ephemeral key/);
  assert.match(result.log, /BACKEND=filesystem/);
  assert.match(result.log, /KEY=generated-ephemeral-key/);
  assert.match(result.log, /ARGS=-m uvicorn backend\.app\.main:app/);
});
