// Greedy nearest-neighbour tour + 2-opt (neighbour lists) for stipple points.
// then alternates with Or-opt (move runs of 1-3 points elsewhere) to remove leftover long jumps.
// usage: tsp in.txt out.txt   (in: n then "x y" lines; out: tour indices)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define K 10
static int n; static double *X,*Y; static int *tour,*pos,*nb;
static double d(int a,int b){double dx=X[a]-X[b],dy=Y[a]-Y[b];return sqrt(dx*dx+dy*dy);}
static void rev(int i,int j){ // reverse tour[i..j] (i<=j)
  while(i<j){int t=tour[i];tour[i]=tour[j];tour[j]=t;pos[tour[i]]=i;pos[tour[j]]=j;i++;j--;}
}
// Or-opt: take a run of L=1..3 points out of the tour and reinsert it (either way round)
// between two neighbouring points elsewhere, when that makes the tour shorter.
static int or_opt(int*tmp){int moves=0;
  for(int L=1;L<=3;L++)for(int i=0;i<n;i++){
    int s1=tour[i],s2=tour[(i+L-1)%n],p=tour[(i-1+n)%n],nx=tour[(i+L)%n];
    double gain=d(p,s1)+d(s2,nx)-d(p,nx);if(gain<=1e-9)continue;
    int ba=-1,brv=0;double best=gain-1e-9;
    for(int e=0;e<2;e++){int s=e?s2:s1;
      for(int k=0;k<K;k++){int c=nb[s*K+k];if(d(s,c)>=gain)break;
        int pc=pos[c];
        for(int side=0;side<2;side++){
          int a=side?tour[(pc-1+n)%n]:c,b=side?c:tour[(pc+1)%n];
          if((pos[a]-i+n)%n<L||(pos[b]-i+n)%n<L)continue;      // edge touches the run
          double f=d(a,s1)+d(s2,b)-d(a,b),r=d(a,s2)+d(s1,b)-d(a,b);
          if(f<best){best=f;ba=a;brv=0;}
          if(r<best){best=r;ba=a;brv=1;}}}}
    if(ba<0)continue;
    int seg[3];for(int t=0;t<L;t++)seg[t]=tour[(i+t)%n];
    int m=0;for(int t=0;t<n-L;t++){int x=tour[(i+L+t)%n];tmp[m++]=x;
      if(x==ba)for(int u=0;u<L;u++)tmp[m++]=brv?seg[L-1-u]:seg[u];}
    memcpy(tour,tmp,n*sizeof(int));for(int t=0;t<n;t++)pos[tour[t]]=t;moves++;}
  return moves;}
int main(int c,char**v){
  FILE*f=fopen(v[1],"r");fscanf(f,"%d",&n);X=malloc(n*8);Y=malloc(n*8);
  for(int i=0;i<n;i++)fscanf(f,"%lf %lf",&X[i],&Y[i]);fclose(f);
  tour=malloc(n*4);pos=malloc(n*4);nb=malloc(n*K*4);
  // neighbour lists (brute force, fine for ~10k)
  for(int i=0;i<n;i++){double bd[K];int bi[K];for(int k=0;k<K;k++){bd[k]=1e18;bi[k]=i;}
    for(int j=0;j<n;j++){if(j==i)continue;double dd=d(i,j);if(dd<bd[K-1]){int k=K-1;
      while(k>0&&bd[k-1]>dd){bd[k]=bd[k-1];bi[k]=bi[k-1];k--;}bd[k]=dd;bi[k]=j;}}
    for(int k=0;k<K;k++)nb[i*K+k]=bi[k];}
  // nearest neighbour tour
  char*used=calloc(n,1);int cur=0;used[0]=1;tour[0]=0;
  for(int s=1;s<n;s++){int best=-1;double bd=1e18;
    for(int k=0;k<K;k++){int j=nb[cur*K+k];if(!used[j]&&d(cur,j)<bd){bd=d(cur,j);best=j;}}
    if(best<0)for(int j=0;j<n;j++)if(!used[j]&&d(cur,j)<bd){bd=d(cur,j);best=j;}
    used[best]=1;tour[s]=best;cur=best;}
  for(int i=0;i<n;i++)pos[tour[i]]=i;
  int*tmp=malloc(n*sizeof(int)),passes=0,rounds=0,ormoves=0,moved;
  do{ // 2-opt with neighbour lists, then Or-opt; repeat while Or-opt still finds moves
  int improved=1;
  while(improved&&passes<300){improved=0;passes++;
    for(int i=0;i<n;i++){int a=tour[i],b=tour[(i+1)%n];double dab=d(a,b);
      for(int k=0;k<K;k++){int cc=nb[a*K+k];double dac=d(a,cc);if(dac>=dab)break;
        int j=pos[cc];int dd_=tour[(j+1)%n];
        double delta=dac+d(b,dd_)-dab-d(cc,dd_);
        if(delta<-1e-9){int p=i+1,q=j;if(p>q){p=j+1;q=i;}
          rev(p,q);
          improved=1;a=tour[i];b=tour[(i+1)%n];dab=d(a,b);}}
      // predecessor variant: edges (p,a) and (pc,c)
      {int ia=i;int a2=tour[ia],pa=tour[(ia-1+n)%n];double dpa=d(pa,a2);
      for(int k=0;k<K;k++){int cc=nb[a2*K+k];double dac=d(a2,cc);if(dac>=dpa)break;
        int j=pos[cc];int pc=tour[(j-1+n)%n];
        double delta=dac+d(pa,pc)-dpa-d(pc,cc);
        if(delta<-1e-9){int p,q;if(ia<j){p=ia;q=j-1;}else{p=j;q=ia-1;}
          if(p<=q){rev(p,q);improved=1;}break;}}}}}
  moved=or_opt(tmp);ormoves+=moved;
  }while(moved&&++rounds<20);
  double L=0;for(int i=0;i<n;i++)L+=d(tour[i],tour[(i+1)%n]);
  fprintf(stderr,"2-opt passes %d, or-opt moves %d, length %.0f\n",passes,ormoves,L);
  f=fopen(v[2],"w");for(int i=0;i<n;i++)fprintf(f,"%d\n",tour[i]);fclose(f);return 0;}
