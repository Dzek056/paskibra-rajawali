import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
}

const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { transport: WebSocket },
});

await mkdir("backup/storage", { recursive: true });

const { data: buckets, error } = await supabase.storage.listBuckets();
if (error) throw error;

async function walk(bucket, folder = "") {
  const { data: items, error } = await supabase.storage
    .from(bucket)
    .list(folder, { limit: 1000 });

  if (error) throw new Error(`${bucket}/${folder}: ${error.message}`);

  for (const item of items ?? []) {
    const name = folder ? `${folder}/${item.name}` : item.name;

    if (item.id === null) {
      await walk(bucket, name);
      continue;
    }

    const { data, error: downloadError } = await supabase.storage
      .from(bucket)
      .download(name);

    if (downloadError) {
      throw new Error(`${bucket}/${name}: ${downloadError.message}`);
    }

    const dest = path.join("backup/storage", bucket, name);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, Buffer.from(await data.arrayBuffer()));
  }
}

for (const bucket of buckets ?? []) {
  await walk(bucket.name);
}

console.log("Storage backup complete");
