import struct, zlib
class Bits:
    def __init__(self,d,pos=0): self.d=d; self.bitpos=pos*8
    def u(self,n):
        v=0
        for _ in range(n):
            byte=self.d[self.bitpos>>3]; bit=(byte>>(7-(self.bitpos&7)))&1
            v=(v<<1)|bit; self.bitpos+=1
        return v
    def s(self,n):
        v=self.u(n)
        if n and (v & (1<<(n-1))): v-=1<<n
        return v
    def align(self): self.bitpos=(self.bitpos+7)&~7
    def pos(self): return self.bitpos>>3
def rect(b):
    nb=b.u(5); r=[b.s(nb) for _ in range(4)]; b.align(); return r
def parse_tags(d,pos,end):
    out=[]
    while pos+2<=end:
        h=struct.unpack('<H',d[pos:pos+2])[0]; pos+=2
        c=h>>6; l=h&0x3f
        if l==0x3f: l=struct.unpack('<I',d[pos:pos+4])[0]; pos+=4
        out.append((c,pos,l)); pos+=l
        if c==0: break
    return out
