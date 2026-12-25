"""Keeps the people in users.json out of CI output.

make <fixtures> <out>    copy the fixtures, with an invented person behind every user id
check <fixtures> <path>..  fail when a file holds anything that identifies an original user

Only field names and file names are printed, never a value.
"""
import json
import pathlib
import shutil
import sys

# Links between documents and flags. Everything else about a user is invented or dropped.
KEPT = ("_id", "reviews", "likedReviews", "dislikedReviews", "admin", "verified", "isGoogleUser")
PRIVATE = ("username", "email", "googleID", "profileImg", "password", "verificationToken")


def users(fixtures):
    return json.loads((pathlib.Path(fixtures) / "users.json").read_text("utf-8"))


def make(fixtures, out):
    out = pathlib.Path(out)
    out.mkdir(parents=True)
    for name in ("units.json", "reviews.json"):
        shutil.copy(pathlib.Path(fixtures) / name, out / name)
    made = []
    for n, user in enumerate(users(fixtures), 1):
        made.append({k: user[k] for k in KEPT if k in user} | {
            "username": f"student{n}",
            "email": f"demo{n:04}@student.monash.edu",
            "googleID": f"made-up-{n}",
        })
    (out / "users.json").write_text(json.dumps(made), "utf-8")


def private_values(fixtures):
    for user in users(fixtures):
        for field in PRIVATE:
            value = user.get(field)
            if isinstance(value, str) and value:
                yield field, value
                if field == "email":
                    yield "email name", value.split("@")[0]


def check(fixtures, paths):
    found = list(private_values(fixtures))
    files = [f for p in map(pathlib.Path, paths) for f in (p.rglob("*") if p.is_dir() else [p]) if f.is_file()]
    leaks = 0
    for file in files:
        data = file.read_bytes().lower()
        for field in sorted({f for f, v in found if v.lower().encode() in data}):
            print(f"{file}: holds an original {field}")
            leaks += 1
    print(f"{len(files)} files checked for {len(found)} values: {leaks} leaks")
    return 1 if leaks or not files or not found else 0


if __name__ == "__main__":
    command, fixtures, *rest = sys.argv[1:]
    sys.exit(make(fixtures, rest[0]) if command == "make" else check(fixtures, rest))
