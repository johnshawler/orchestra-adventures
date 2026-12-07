#!/usr/bin/env python3
"""Publish the test branch to johnshawler.com/orchestra/test/ (the real game at /orchestra/ is not touched).

    python3 publish-test.py "What changed" ["extra commit message paragraph" ...]

Builds the test page, checks the script parses, commits and pushes the test branch, deploys the test page's Worker, then
waits until the address serves exactly this build and adds the change to the project board.
"""
import os, subprocess, sys, time
import board
from release import HERE, build, fetch, git, read

URL, PAGE = 'https://johnshawler.com/orchestra/test/', os.path.join('deploy', 'test-page', 'src', 'page.html')


def main():
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        sys.exit(__doc__)
    if git('branch', '--show-current') != 'test':
        sys.exit('Switch to the test branch first: git switch test')
    git('fetch', '-q', 'origin', 'test')
    if int(git('rev-list', '--count', 'HEAD..origin/test')):
        sys.exit('GitHub has newer work on the test branch. Run "git pull" first, then publish again.')
    build(PAGE, 'test')
    changed = bool(git('status', '--porcelain'))
    if changed:
        git('add', '-A')
        git('commit', '-q', '-m', sys.argv[1].strip(), *[a for p in sys.argv[2:] for a in ('-m', p)])
    git('push', '-q', 'origin', 'HEAD:test')
    subprocess.run(['npx', '-y', 'wrangler@latest', 'deploy'], cwd=os.path.join(HERE, 'deploy', 'test-page'), check=True, stdout=subprocess.DEVNULL)
    want, start = read(os.path.join(HERE, PAGE)), time.time()
    while fetch(URL) != want:
        if time.time() - start > 120:
            sys.exit('Deployed, but the address still serves an older build after 2 minutes.')
        time.sleep(3)
    print(f'Live at {URL} ({time.time() - start:.0f}s)')
    if changed:
        board.add(sys.argv[1].strip(), git('rev-parse', 'HEAD'), 'In Progress', board.ON_TEST)


if __name__ == '__main__':
    main()
