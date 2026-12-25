// Path-traced light baker. For each texel it gathers light from every lamp (soft shadows from a round
// bulb, bare or inside a shade) and from the open sky, with two extra bounces off coloured surfaces.
// Build: gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC bake.c -o bake.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}V;
static inline V v(float x,float y,float z){V a={x,y,z};return a;}
static inline V add(V a,V b){return v(a.x+b.x,a.y+b.y,a.z+b.z);} static inline V sub(V a,V b){return v(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline V mul(V a,float k){return v(a.x*k,a.y*k,a.z*k);} static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);} static inline V norm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-20f));}
typedef struct{float lo[3],hi[3];int a,n;}Node;           // n>0: leaf with n triangles from a; else children a, a+1
typedef struct{V p,e1,e2,n;}Tri;
static Node*N;static int nn;static Tri*T;static int*I;static float*C;static const float*G;static int nt;
static int cmpax;static int cmp(const void*a,const void*b){float d=C[*(int*)a*3+cmpax]-C[*(int*)b*3+cmpax];return d<0?-1:d>0;}
static void bounds(Node*q){for(int k=0;k<3;k++){q->lo[k]=1e9;q->hi[k]=-1e9;}for(int i=q->a;i<q->a+q->n;i++)for(int j=0;j<3;j++)for(int k=0;k<3;k++){float t=G[I[i]*9+j*3+k];if(t<q->lo[k])q->lo[k]=t;if(t>q->hi[k])q->hi[k]=t;}}
static float area(const float*l,const float*h){float a=h[0]-l[0],b=h[1]-l[1],c=h[2]-l[2];return a*b+b*c+c*a;}
static void split(int id){
  Node*q=&N[id];if(q->n<=4)return;int best=-1,bi=0;float bc=area(q->lo,q->hi)*q->n;
  for(int ax=0;ax<3;ax++){                                  // binned surface-area heuristic
    float mn=1e9,mx=-1e9;for(int i=q->a;i<q->a+q->n;i++){float c=C[I[i]*3+ax];if(c<mn)mn=c;if(c>mx)mx=c;}if(mx-mn<1e-6f)continue;
    enum{B=16};int cnt[B]={0};float lo[B][3],hi[B][3];for(int b=0;b<B;b++)for(int k=0;k<3;k++){lo[b][k]=1e9;hi[b][k]=-1e9;}
    for(int i=q->a;i<q->a+q->n;i++){int b=(int)((C[I[i]*3+ax]-mn)/(mx-mn)*B);if(b>B-1)b=B-1;cnt[b]++;for(int j=0;j<3;j++)for(int k=0;k<3;k++){float t=G[I[i]*9+j*3+k];if(t<lo[b][k])lo[b][k]=t;if(t>hi[b][k])hi[b][k]=t;}}
    float rA[B];int rN[B];float l[3]={1e9,1e9,1e9},h[3]={-1e9,-1e9,-1e9};int c=0;
    for(int b=B-1;b>0;b--){c+=cnt[b];for(int k=0;k<3;k++){if(lo[b][k]<l[k])l[k]=lo[b][k];if(hi[b][k]>h[k])h[k]=hi[b][k];}rA[b]=c?area(l,h):0;rN[b]=c;}
    float L[3]={1e9,1e9,1e9},H[3]={-1e9,-1e9,-1e9};c=0;
    for(int b=0;b<B-1;b++){c+=cnt[b];for(int k=0;k<3;k++){if(lo[b][k]<L[k])L[k]=lo[b][k];if(hi[b][k]>H[k])H[k]=hi[b][k];}if(c&&rN[b+1]){float s=area(L,H)*c+rA[b+1]*rN[b+1];if(s<bc){bc=s;best=ax;bi=c;}}}
  }
  if(best<0){if(q->n<=16)return;best=0;bi=q->n/2;}
  cmpax=best;qsort(I+q->a,q->n,sizeof(int),cmp);
  int l=nn;nn+=2;N[l].a=q->a;N[l].n=bi;N[l+1].a=q->a+bi;N[l+1].n=q->n-bi;q->a=l;q->n=0;bounds(&N[l]);bounds(&N[l+1]);split(l);split(l+1);
}
void build(const float*tris,int n){
  G=tris;nt=n;N=realloc(N,sizeof(Node)*(2*n+2));T=realloc(T,sizeof(Tri)*n);I=realloc(I,4*n);C=realloc(C,12*n);
  for(int i=0;i<n;i++){I[i]=i;for(int k=0;k<3;k++)C[i*3+k]=(G[i*9+k]+G[i*9+3+k]+G[i*9+6+k])/3;}
  nn=1;N[0].a=0;N[0].n=n;bounds(&N[0]);split(0);
  for(int i=0;i<n;i++){const float*g=G+I[i]*9;V a=v(g[0],g[1],g[2]);T[i].p=a;T[i].e1=sub(v(g[3],g[4],g[5]),a);T[i].e2=sub(v(g[6],g[7],g[8]),a);T[i].n=norm(cross(T[i].e1,T[i].e2));}
}
static int hit(V o,V d,float mx,int any,float*th){
  int st[64],sp=0,h=-1;float t=mx;V r=v(1/d.x,1/d.y,1/d.z);st[sp++]=0;
  while(sp){Node*q=&N[st[--sp]];
    float a=(q->lo[0]-o.x)*r.x,b=(q->hi[0]-o.x)*r.x,c=(q->lo[1]-o.y)*r.y,e=(q->hi[1]-o.y)*r.y,f=(q->lo[2]-o.z)*r.z,g=(q->hi[2]-o.z)*r.z;
    float n0=fmaxf(fmaxf(fminf(a,b),fminf(c,e)),fminf(f,g)),n1=fminf(fminf(fmaxf(a,b),fmaxf(c,e)),fmaxf(f,g));if(n1<0||n0>n1||n0>t)continue;
    if(q->n)for(int i=q->a;i<q->a+q->n;i++){Tri*k=&T[i];V p=cross(d,k->e2);float det=dot(k->e1,p);if(fabsf(det)<1e-12f)continue;float iv=1/det;V s=sub(o,k->p);float u=dot(s,p)*iv;if(u<0||u>1)continue;V w=cross(s,k->e1);float vv=dot(d,w)*iv;if(vv<0||u+vv>1)continue;float tt=dot(k->e2,w)*iv;if(tt>1e-4f&&tt<t){t=tt;h=i;if(any)return h;}}
    else{Node*l=&N[q->a];int near=q->a,far=q->a+1;float dl=0;float ex=l->hi[0]-l->lo[0],ey=l->hi[1]-l->lo[1],ez=l->hi[2]-l->lo[2];(void)ex;(void)ey;(void)ez;Node*m=l+1;dl=(l->lo[0]+l->hi[0]-m->lo[0]-m->hi[0])*d.x+(l->lo[1]+l->hi[1]-m->lo[1]-m->hi[1])*d.y+(l->lo[2]+l->hi[2]-m->lo[2]-m->hi[2])*d.z;if(dl>0){int z=near;near=far;far=z;}st[sp++]=far;st[sp++]=near;}
  }
  *th=t;return h;
}
static inline float rnd(uint32_t*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s>>8)*(1/16777216.f);}
static V hemi(V n,float a,float b){float r=sqrtf(a),p=6.2831853f*b;V t=norm(fabsf(n.y)<.9f?cross(n,v(0,1,0)):cross(n,v(1,0,0))),s=cross(n,t);return norm(add(add(mul(t,r*cosf(p)),mul(s,r*sinf(p))),mul(n,sqrtf(fmaxf(0,1-a)))));}
static float sky(V d){return d.y>0?.62f+.38f*d.y:.16f;}
static const unsigned char*FL;                              // per triangle: 1 seen from both sides, 2 belongs to a part that can move away
static const int*PT;                                         // per triangle: the piece it belongs to
void flags(const unsigned char*f,const int*p){FL=f;PT=p;}
static int NL;static const float*LP;                         // 5 numbers per lamp: x y z of the bulb, bulb radius, shade bottom radius (0 = bare)
// Light from one point on the bulb: bright through the shade's openings, dim and warm through its cloth.
static float shade(V d,float R){if(R<=0)return 1;const float DOWN=.28f*R,UPH=.52f*R,RU=.42f*R,SIDE=.17f,RD=R;float r=sqrtf(d.x*d.x+d.z*d.z);if(d.y<0){float q=r/-d.y*DOWN;return q<RD?1:SIDE;}if(d.y>1e-4f){float q=r/d.y*UPH;return q<RU?.8f:SIDE;}return SIDE;}
static float lamp(int l,V p,V n,uint32_t*s,int ns){
  const float*W=LP+l*5,RB=W[3];V c=v(W[0],W[1],W[2]),q=sub(c,p);if(dot(q,n)<-RB)return 0;float sum=0;
  for(int i=0;i<ns;i++){float z=1-2*(i+rnd(s))/ns,a=6.2831853f*rnd(s),r=sqrtf(1-z*z);V b=add(c,mul(v(r*cosf(a),z,r*sinf(a)),RB)),d=sub(b,p);float dd=dot(d,d),di=sqrtf(dd);d=mul(d,1/di);float co=dot(d,n);if(co<=0)continue;
    float e=shade(mul(d,-1),W[4])*co/(3.14159f*fmaxf(dd,RB*RB*3));float t;if(hit(p,d,di-RB*1.2f,1,&t)<0)sum+=e;}
  return sum/ns;
}
// texels: position + normal (6 floats). out per texel: one value per lamp, then sky r g b, then how much of it is buried:
// the share of rays that meet the inside of a closed shape. Buried points are dark for no reason anyone can see.
void bake(const float*tx,int n,const float*alb,const float*lamps,int nl,int ns,int nd,float*out){
  NL=nl;LP=lamps;int w=nl+4;
  #pragma omp parallel for schedule(dynamic,512)
  for(int i=0;i<n;i++){
    uint32_t s=(uint32_t)i*2654435761u+977;if(!s)s=1;for(int k=0;k<3;k++)rnd(&s);
    V nr=v(tx[i*6+3],tx[i*6+4],tx[i*6+5]),p=add(v(tx[i*6],tx[i*6+1],tx[i*6+2]),mul(nr,.004f));float a[16]={0};
    for(int l=0;l<nl;l++)a[l]=lamp(l,p,nr,&s,nd);
    int sq=(int)sqrtf(ns);float ox=rnd(&s),oy=rnd(&s),inv=1.f/(sq*sq);
    for(int k=0;k<sq*sq;k++){
      V o=p,m=nr;float c[3]={1,1,1};
      for(int b=0;b<3;b++){
        float u1=b?rnd(&s):(k%sq+rnd(&s))/sq,u2=b?rnd(&s):(k/sq+rnd(&s))/sq;(void)ox;(void)oy;
        V d=hemi(m,u1,u2);float t;int h=hit(o,d,1e9,0,&t);
        if(b==0&&h>=0&&FL&&!(FL[I[h]]&1)&&dot(T[h].n,d)>0)a[nl+3]+=inv;
        if(h<0){float g=sky(d);for(int q=0;q<3;q++)a[nl+q]+=c[q]*g*inv;break;}
        V hn=T[h].n;if(dot(hn,d)>0)hn=mul(hn,-1);o=add(add(o,mul(d,t)),mul(hn,.003f));m=hn;const float*al=alb+I[h]*3;for(int q=0;q<3;q++)c[q]*=al[q];
        float lu=(c[0]*.45f+c[1]*.4f+c[2]*.15f);                    // lamps are warm, so weight red more
        for(int l=0;l<nl;l++)a[l]+=fminf(lu*lamp(l,o,hn,&s,1),.09f)*inv;   // the cap stops single bright rays leaving specks
        if(b==2)for(int q=0;q<3;q++)a[nl+q]+=c[q]*.1f*inv;
      }
    }
    for(int k=0;k<w;k++)out[i*w+k]=a[k];
  }
}
// How much of what a texel looks at, close by, is another part that can move away (a wall, a roof, a lid).
void facing(const float*tx,const int*own,int n,float reach,float*out){
  #pragma omp parallel for schedule(dynamic,512)
  for(int i=0;i<n;i++){uint32_t s=(uint32_t)i*2891336453u+77;for(int k=0;k<3;k++)rnd(&s);V nr=v(tx[i*6+3],tx[i*6+4],tx[i*6+5]),p=add(v(tx[i*6],tx[i*6+1],tx[i*6+2]),mul(nr,.004f));int c=0;for(int k=0;k<16;k++){float t;V d=norm(add(hemi(nr,rnd(&s),rnd(&s)),mul(nr,1.2f)));int h=hit(p,d,reach,0,&t);if(h>=0&&(FL[I[h]]&2)&&PT[I[h]]!=own[i])c++;}out[i]=c/16.f;}
}
// 1 as soon as one ray leaves the scene, used to throw away triangles nobody can ever see.
void escape(const float*tx,int n,int ns,int two,float*out){
  (void)two;
  #pragma omp parallel for schedule(dynamic,256)
  for(int i=0;i<n;i++){uint32_t s=(uint32_t)i*747796405u+31;V nr=v(tx[i*6+3],tx[i*6+4],tx[i*6+5]),p=add(v(tx[i*6],tx[i*6+1],tx[i*6+2]),mul(nr,.003f));int c=0;for(int k=0;k<ns;k++){float t;if(hit(p,hemi(nr,rnd(&s),rnd(&s)),1e9,1,&t)<0){c=1;break;}}out[i]=c;}
}
// Rasterise triangles into the atlas. id = -1 where empty. Covers every texel a triangle touches.
void raster(const float*uv,const float*pos,const float*nor,int n,int S,float*tx,int*id,float*cov){
  for(int i=0;i<S*S;i++){id[i]=-1;cov[i]=-1e9;}
  for(int t=0;t<n;t++){const float*u=uv+t*6;float ax=u[0]*S,ay=u[1]*S,bx=u[2]*S,by=u[3]*S,cx=u[4]*S,cy=u[5]*S,D=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(fabsf(D)<1e-9f)continue;
    int x0=fmaxf(0,floorf(fminf(ax,fminf(bx,cx))-1)),x1=fminf(S-1,ceilf(fmaxf(ax,fmaxf(bx,cx))+1)),y0=fmaxf(0,floorf(fminf(ay,fminf(by,cy))-1)),y1=fminf(S-1,ceilf(fmaxf(ay,fmaxf(by,cy))+1));
    float la=hypotf(cx-bx,cy-by)/fabsf(D),lb=hypotf(ax-cx,ay-cy)/fabsf(D),lc=hypotf(bx-ax,by-ay)/fabsf(D);
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f,py=y+.5f,b=((px-ax)*(cy-ay)-(cx-ax)*(py-ay))/D,c=((bx-ax)*(py-ay)-(px-ax)*(by-ay))/D,a=1-b-c;
      float m=fminf(a/la,fminf(b/lb,c/lc));if(m<-.75f)continue;int k=y*S+x;if(m<=cov[k])continue;if(cov[k]>=0&&m<cov[k])continue;cov[k]=m;id[k]=t;   // m = distance in texels to the nearest edge
      a=fmaxf(a,0);b=fmaxf(b,0);c=fmaxf(c,0);float s=1/(a+b+c);a*=s;b*=s;c*=s;for(int q=0;q<3;q++){tx[k*6+q]=pos[t*9+q]*a+pos[t*9+3+q]*b+pos[t*9+6+q]*c;tx[k*6+3+q]=nor[t*9+q]*a+nor[t*9+3+q]*b+nor[t*9+6+q]*c;}
      V z=norm(v(tx[k*6+3],tx[k*6+4],tx[k*6+5]));tx[k*6+3]=z.x;tx[k*6+4]=z.y;tx[k*6+5]=z.z;}
  }
}
// Edge-aware smoothing in the atlas: neighbours only count if they are close in space and face the same way, and if the light
// differs by no more than chance would. ns rays leave a spread of about .5/sqrt(ns) in the root of the light, the same in dark and
// bright places, so shaded walls get as clean as lit ones. Differences are read from a slightly blurred copy, or grains would pass for edges.
void denoise(float*im,const float*tx,const int*id,int S,int w,int pass,float sp,int ns){
  float*o=malloc(sizeof(float)*S*S*w),*gd=malloc(sizeof(float)*S*S*w);static const float g[5]={.0625f,.25f,.375f,.25f,.0625f};float sd=.5f/sqrtf(ns);
  for(int ps=0;ps<pass;ps++)for(int half=0;half<2;half++){int st=half?1<<ps:1;float tol=fmaxf(.009f,sd*1.5f*powf(.6f,ps)),iv=.5f/(tol*tol);
    #pragma omp parallel for schedule(dynamic,16)
    for(int y=0;y<S;y++)for(int x=0;x<S;x++){int k=y*S+x;if(id[k]<0)continue;float a[8]={0},W[8]={0};
      for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){int X=x+i*st,Y=y+j*st;if(X<0||Y<0||X>=S||Y>=S)continue;int q=Y*S+X;if(id[q]<0)continue;const float*p=tx+k*6,*r=tx+q*6;float d=0,n=0;for(int z=0;z<3;z++){float e=p[z]-r[z];d+=e*e;n+=p[3+z]*r[3+z];}if(n<.9f||d>sp*sp*st*st*8)continue;
        float f=g[i+2]*g[j+2];for(int c=0;c<w;c++){if(!half){a[c]+=sqrtf(im[q*w+c])*f;W[c]+=f;continue;}float e=gd[q*w+c]-gd[k*w+c],t=f*expf(-e*e*iv);a[c]+=im[q*w+c]*t;W[c]+=t;}}
      float*to=half?o:gd;for(int c=0;c<w;c++)to[k*w+c]=W[c]>0?a[c]/W[c]:half?im[k*w+c]:sqrtf(im[k*w+c]);}
    if(half)for(int k=0;k<S*S;k++)if(id[k]>=0)memcpy(im+k*w,o+k*w,sizeof(float)*w);}
  free(o);free(gd);
}
