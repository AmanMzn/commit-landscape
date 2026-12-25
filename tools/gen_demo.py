#!/usr/bin/env python3
"""Generate the synthetic demo.json (6 authors, ~100 days). Deterministic."""
import json, random, datetime

random.seed(42)
authors = ["alice", "bob", "carol", "dave", "eve", "frank"]
weights = [32, 25, 19, 12, 8, 4]
dirs = {
    "src/api": ["client.ts", "routes.ts", "auth.ts", "cache.ts", "errors.ts"],
    "src/components": ["Button.tsx", "Modal.tsx", "Table.tsx", "Form.tsx", "Nav.tsx", "Chart.tsx"],
    "src/utils": ["helpers.ts", "dates.ts", "format.ts"],
    "src/pages": ["Home.tsx", "Settings.tsx", "Login.tsx", "Dashboard.tsx"],
    "docs": ["README.md", "GUIDE.md", "API.md"],
    "tests": ["api.test.ts", "ui.test.ts", "utils.test.ts"],
    "build": ["webpack.js", "ci.yml"],
    "db": ["schema.sql", "migrate.js", "seed.js"],
}
dweight = {"src/api": 5, "src/components": 6, "src/utils": 2, "src/pages": 4, "docs": 1.2, "tests": 2.5, "build": 1, "db": 2}
feat = ["add", "implement", "refactor", "improve", "update", "extend", "introduce"]
fixm = ["fix crash in", "fix bug in", "fix regression in", "revert broken change to", "fix null pointer in"]
start = datetime.date(2025, 4, 1)
commits = []
storm_days = {38: "src/api", 39: "src/api", 40: "src/api", 71: "src/components", 72: "src/components", 90: "db"}
for day in range(100):
    d = start + datetime.timedelta(days=day)
    if d.weekday() >= 5 and random.random() < 0.7:
        continue
    k = random.choice([1, 2, 2, 3, 4]) + (3 if day in storm_days else 0)
    for _ in range(k):
        # directories unlock gradually so the landscape grows over time
        avail = [x for i, x in enumerate(dirs) if day >= i * 6]
        if day in storm_days and random.random() < .8:
            dn = storm_days[day]
            fix = True
        else:
            dn = random.choices(avail, [dweight[x] for x in avail])[0]
            fix = random.random() < 0.08
        nf = random.choice([1, 1, 2, 3])
        files = []
        for f in random.sample(dirs[dn], min(nf, len(dirs[dn]))):
            big = random.random() < .15
            a = int(random.expovariate(1 / (110 if big else 28))) + 2
            r = int(a * random.uniform(.05, .7)) if not fix else int(a * random.uniform(.3, 1))
            files.append({"path": f"{dn}/{f}", "add": a, "del": r})
        w = random.choice(dirs[dn])
        msg = (random.choice(fixm) if fix else random.choice(feat)) + " " + w.split(".")[0]
        t = datetime.datetime(d.year, d.month, d.day, random.randint(8, 20), random.randint(0, 59))
        commits.append({"sha": "%07x" % random.getrandbits(28), "date": t.isoformat() + "Z",
                        "author": random.choices(authors, weights)[0], "message": msg, "files": files})
commits.sort(key=lambda c: c["date"])
json.dump({"repo": "demo/aurora (synthetic)", "synthetic": True, "commits": commits}, open("demo.json", "w"), separators=(",", ":"))
print(len(commits), "commits")
