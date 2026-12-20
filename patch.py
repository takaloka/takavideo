"""Fail-fast string patching for the build.

Every patch target must exist. A missing needle used to be a silent no-op, so an
unrelated edit to base.html or updated.html could drop a patch and still produce
a build that passed `node --check`. Src.replace and Src.resub raise instead.
"""
import re


class PatchMissing(SystemExit):
 def __init__(self, kind, needle, detail=''):
  super().__init__('build patch failed: %s not found%s\n  %r' % (kind, detail, needle[:160]))


class Src(str):
 """A str that refuses to replace text it cannot find.

 str.replace and re.sub return plain str, so every operation re-wraps its result
 to keep the guarantee across chained calls.
 """

 def replace(self, old, new, count=-1):
  if old not in self:
   raise PatchMissing('literal', old)
  return Src(str.replace(self, old, new, count))

 def resub(self, pattern, repl, count=0, flags=0, expect=None):
  out, hits = re.subn(pattern, repl, self, count=count, flags=flags)
  if hits == 0:
   raise PatchMissing('pattern', pattern)
  if expect is not None and hits != expect:
   raise PatchMissing('pattern', pattern, ' with %d matches, expected %d' % (hits, expect))
  return Src(out)

 def replace_any(self, pairs, label=''):
  """Apply whichever of several alternative spellings are present.

  For patches written as a set of variants (`class="x"` vs `class="x `), none
  of them is individually required, but at least one must match.
  """
  out = self
  for old, new in pairs:
   if old in out:
    out = Src(str.replace(out, old, new))
  if out == self:
   raise PatchMissing('any variant of', label or pairs[0][0])
  return out

 def require(self, needle, detail=''):
  if needle not in self:
   raise PatchMissing('anchor', needle, detail)
  return self

 def splice(self, start, end, repl):
  """Replace everything from `start` up to the following `end` anchor."""
  self.require(start)
  i = str.index(self, start)
  try:
   j = str.index(self, end, i)
  except ValueError:
   raise PatchMissing('anchor', end, ' after %r' % start[:60]) from None
  return Src(self[:i] + repl + self[j:])
