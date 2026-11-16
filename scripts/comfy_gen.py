#!/usr/bin/env python3
"""Submit a ComfyUI workflow (SD1.5 sprite-sheet gen), poll, download output.
Usage: comfy_gen.py PROMPT_FILE NEG_FILE WIDTH HEIGHT OUT_PREFIX [SEED]
Prints output PNG paths (one per line) on stdout."""
import json, sys, urllib.request, urllib.parse, time, os, uuid

SERVER = "http://10.0.0.112:8188"

def post_json(endpoint, payload):
    req = urllib.request.Request(SERVER + endpoint,
        data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=30))

def get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()

def build_workflow(pos, neg, w, h, seed, n=2):
    return {
        "1": {"class_type": "CheckpointLoaderSimple",
              "inputs": {"ckpt_name": "v1-5-pruned-emaonly-fp16.safetensors"}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": pos, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": neg, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": n}},
        "5": {"class_type": "KSampler", "inputs": {
            "seed": seed, "steps": 34, "cfg": 7.5,
            "sampler_name": "dpmpp_2m_sde", "scheduler": "karras", "denoise": 1.0,
            "model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0]}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "teltnaug_boss"}},
    }

def main():
    pos = open(sys.argv[1]).read().strip()
    neg = open(sys.argv[2]).read().strip()
    w, h = int(sys.argv[3]), int(sys.argv[4])
    out_prefix = sys.argv[5]
    seed = int(sys.argv[6]) if len(sys.argv) > 6 else int(time.time()) % 10**8
    client_id = uuid.uuid4().hex
    prompt = {"prompt": build_workflow(pos, neg, w, h, seed), "client_id": client_id}
    res = post_json("/prompt", prompt)
    pid = res["prompt_id"]
    print(f"submitted {pid}", file=sys.stderr)
    for _ in range(240):
        time.sleep(2)
        hist = json.load(urllib.request.urlopen(f"{SERVER}/history/{pid}", timeout=30))
        if pid in hist:
            outs = []
            for node_out in hist[pid].get("outputs", {}).values():
                for img in node_out.get("images", []):
                    fname = img.get("filename") or img.get("file")
                    data = get(f"{SERVER}/view?{urllib.parse.urlencode({'filename': fname, 'subfolder': img.get('subfolder',''), 'type': img.get('type','output')})}")
                    local = os.path.join(os.path.dirname(out_prefix) or ".", os.path.basename(out_prefix) + "_" + fname)
                    open(local, "wb").write(data)
                    outs.append(local)
            print("\n".join(outs))
            return
        # check queue failure
        q = json.load(urllib.request.urlopen(SERVER + "/queue", timeout=30))
        if not any(item[1] == pid for item in q.get("queue_running", [])) and not any(item[1] == pid for item in q.get("queue_pending", [])):
            sys.exit(f"job {pid} vanished from queue")
    sys.exit("timeout waiting for generation")

main()
