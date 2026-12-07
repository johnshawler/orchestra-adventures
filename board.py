"""Keeps the project board (github.com/users/johnshawler/projects/1) up to date with what has been published.

release.py and publish-test.py call this. Each published change becomes a card, titled with the game's name: In Progress while it is only on the test
page, Done once it is in the real game. The board's own issues are never touched. Needs the GitHub CLI signed in with
project access: gh auth refresh -s project
"""
import json, re, subprocess, sys

BOARD, OWNER, REPO = '1', 'johnshawler', 'https://github.com/johnshawler/orchestra-adventures'
GAME = 'Orchestra Adventures'   # the board is shared with the other games, so each card says which game it is
ON_TEST = 'On the test page'


def gh(*args):
    r = subprocess.run(['gh', 'project', *args, '--format', 'json'], capture_output=True, text=True, timeout=60)
    if r.returncode:
        raise RuntimeError(r.stderr.strip() or 'gh failed')
    return json.loads(r.stdout)


def mark(item, status, note):
    project = gh('view', BOARD, '--owner', OWNER)['id']
    fields = {f['name']: f for f in gh('field-list', BOARD, '--owner', OWNER, '-L', '50')['fields']}
    option = next(o['id'] for o in fields['Status']['options'] if o['name'] == status)
    edit = ['item-edit', '--id', item, '--project-id', project, '--field-id']
    gh(*edit, fields['Planning note']['id'], '--text', note)
    gh(*edit, fields['Status']['id'], '--single-select-option-id', option)


def safely(step):
    def run(*args):
        try:
            step(*args)
        except Exception as e:      # the change is already published, so a board problem is only worth a warning
            print(f'Published, but the project board was not updated: {e}', file=sys.stderr)
    return run


@safely
def add(title, commit, status, note):
    item = gh('item-create', BOARD, '--owner', OWNER, '--title', f'{GAME}: {title}', '--body', f'{REPO}/commit/{commit}')
    mark(item['id'], status, note)
    print(f'Added to the project board: {title}')


@safely
def released(is_in_release, note):
    """Move this game's test page cards whose commits are now in the real game to Done (cards of other repositories are left alone)."""
    for item in gh('item-list', BOARD, '--owner', OWNER, '-L', '1000')['items']:
        sha = re.search(re.escape(REPO) + r'/commit/([0-9a-f]{40})', item['content'].get('body') or '')
        if item['content']['type'] == 'DraftIssue' and item.get('planning note') == ON_TEST and sha and is_in_release(sha.group(1)):
            mark(item['id'], 'Done', note)
            print(f'Moved to Done on the project board: {item["title"]}')
