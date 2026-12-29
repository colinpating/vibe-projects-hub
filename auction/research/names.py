"""Spell player names one way."""
import re, unicodedata
def canon(n):
    n=unicodedata.normalize('NFKD',str(n)).encode('ascii','ignore').decode().lower()
    n=re.sub(r"[.'’\-]",'',n); n=re.sub(r'\b(jr|sr|ii|iii|iv|v)\b','',n); return re.sub(r'\s+',' ',n).strip()
