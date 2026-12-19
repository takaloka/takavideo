def merge(L):
 from difflib import SequenceMatcher
 new=open('updated.html').readlines()
 for op,i,j,a,b in SequenceMatcher(None,L,new,autojunk=False).get_opcodes():
  if op=='equal' or 274<=i<285 or i>=810:continue
  if j==i:L[i-1]+=''.join(new[a:b])
  else:L[i:j]=[''.join(new[a:b])]+['']*(j-i-1)
