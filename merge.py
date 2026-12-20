from patch import PatchMissing

# base.html line ranges (0-based) that updated.html must never rewrite: the
# frozen player block and everything from the bootstrap tail onward. The opcode
# loop keeps len(L) constant, so these indices stay valid for the whole pass.
FROZEN=range(274,285)
TAIL=810

def merge(L):
 from difflib import SequenceMatcher
 if len(L)<=TAIL:
  raise PatchMissing('anchor','base.html line %d'%TAIL,' - base.html has %d lines, so the frozen ranges no longer line up'%len(L))
 new=open('updated.html').readlines()
 for op,i,j,a,b in SequenceMatcher(None,L,new,autojunk=False).get_opcodes():
  if op=='equal' or i in FROZEN or i>=TAIL:continue
  if j==i:L[i-1]+=''.join(new[a:b])
  else:L[i:j]=[''.join(new[a:b])]+['']*(j-i-1)
