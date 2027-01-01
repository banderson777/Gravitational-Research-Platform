// Piecewise Cartesian propagation and 6x6 state transition matrices.
// Coefficients are passed by SciPy. Epochs are seconds from the first grid row.
#include <cmath>
#include <algorithm>
#include <cstring>
#ifdef _WIN32
#define API __declspec(dllexport)
#else
#define API
#endif
using namespace std;
struct Model {
 const double *table,*mu,*z,*A,*B,*C;
 int rows;
 double spacing,resolution;
 // 24 ephemeris sources. Transform to Saturn's frame before interpolation in Python.
 bool rhs(double t,const double *y,double *dy,double *stats,double &limit)const{
  double f=t/spacing;
  int i=int(f); if(i<5||i+6>=rows)return false;
  const double w[12]={1,-11,55,-165,330,-462,462,-330,165,-55,11,-1};
  double p[72]={},a[12],sum=0;
  if(f==i)memcpy(p,table+72*i,sizeof(p));
  else{
   for(int j=0;j<12;j++){a[j]=w[j]/(f-i+5-j);sum+=a[j];}
   for(int j=0;j<12;j++){
    double u=a[j]/sum;
    const double *q=table+72*(i+j-5);
    for(int k=0;k<72;k++)p[k]+=u*q[k];
   }
  }
  double G[3][3]={};
  for(int d=0;d<3;d++){dy[d]=y[d+3];dy[d+3]=0;}
  double speed=sqrt(y[3]*y[3]+y[4]*y[4]+y[5]*y[5]);
  for(int j=0;j<24;j++){
   double *q=p+3*j,r[3]={q[0]-y[0],q[1]-y[1],q[2]-y[2]};
   double s=r[0]*r[0]+r[1]*r[1]+r[2]*r[2],d=sqrt(s);
   if(!(d>1.))return false;
   if(j>=14&&stats){
    stats[j-14]=min(stats[j-14],d);
    double bound=j==23?speed:speed+sqrt(3.794e7/sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]));
    limit=min(limit,d/bound);
   }
   double b=mu[j]/(s*d),u=0;
   if(j!=23){
    double rr=q[0]*q[0]+q[1]*q[1]+q[2]*q[2];
    u=mu[j]/(rr*sqrt(rr));
   }
   for(int k=0;k<3;k++){
    dy[k+3]+=b*r[k]-u*q[k];G[k][k]-=b;
    for(int l=0;l<3;l++)G[k][l]+=3*b/s*r[k]*r[l];
   }
   if(j!=23)continue;
   // Saturn J2, J4, J6 and analytic partials.
   double v=(y[0]*z[0]+y[1]*z[1]+y[2]*z[2])/d,h=60330.*60330./s;
   double P=1,Q=v,D=0,E=1,U=0,V=0,power=1;
   for(int n=2;n<=6;n++){
    double L=((2*n-1)*v*Q-(n-1)*P)/n;
    double M=((2*n-1)*(Q+v*E)-(n-1)*D)/n;
    double N=((2*n-1)*(2*E+v*V)-(n-1)*U)/n;
    P=Q;Q=L;D=E;E=M;U=V;V=N;
    if(n%2)continue;
    power*=h;
    double factor=b*power*(n==2?.01629061510215236:n==4?-.0009351185734877162:.00008676367491774098);
    double radial=(n+1)*L+v*M,der=(n+2)*M+v*N;
    for(int k=0;k<3;k++){
     double x=y[k]/d,acc=radial*x-M*z[k];
     dy[k+3]+=factor*d*acc;
     for(int l=0;l<3;l++){
      double t=y[l]/d;
      G[k][l]+=factor*(-(n+2)*acc*t+radial*((l==k)-x*t)+(der*x-N*z[k])*(z[l]-v*t));
     }
    }
   }
  }
  for(int l=6;l<42;l+=6)for(int k=0;k<3;k++){
   dy[l+k]=y[l+3+k];
   dy[l+3+k]=G[k][0]*y[l]+G[k][1]*y[l+1]+G[k][2]*y[l+2];
  }
  return true;
 }
 bool arc(double t,double dt,const double *start,double *out)const{
  double k[12][42],w[42],y[42]={};
  memcpy(y,start,6*sizeof(double));
  for(int j=0;j<6;j++)y[6+j*7]=1;
  double *stats=out+48;
  for(int i=0;i<10;i++)stats[i]=1e25;
  double end=t+dt,dir=dt>0?1.:-1.;
  for(int n=0;n<20000;n++){
   double lim=21600.;
   if(!rhs(t,y,k[0],stats,lim))return false;
   if(n==0)memcpy(out+42,k[0]+3,3*sizeof(double));
   if(dir*(t-end)>=0){
    memcpy(out,y,sizeof(y));memcpy(out+45,k[0]+3,3*sizeof(double));return true;
   }
   double h=dir*min(lim*resolution,abs(end-t));
   if(abs(h)<1e-6&&abs(end-t)>1e-6)return false;
   for(int j=1;j<=12;j++){
    memcpy(w,y,sizeof(y));
    const double *co=j==12?B:A+12*j;
    for(int l=0;l<j;l++)if(co[l]){
     double fac=co[l]*h;
     for(int u=0;u<42;u++)w[u]+=fac*k[l][u];
    }
    if(j<12&&!rhs(t+C[j]*h,w,k[j],nullptr,lim))return false;
   }
   memcpy(y,w,sizeof(y));t+=h;
  }
  return false;
 }
};
extern "C" API int shoot(const double *table,int rows,double spacing,const double *mu,const double *pole,
 const double *A,const double *B,const double *C,double resolution,int count,const double *args,double *out){
 const Model m={table,mu,pole,A,B,C,rows,spacing,resolution};
 int failed=0;
 #pragma omp parallel for schedule(dynamic,8) reduction(+:failed)
 for(int i=0;i<count;i++){
  const double *row=args+8*i;
  if(row[1]==0||!m.arc(row[0],row[1],row+2,out+58*i))failed++;
 }
 return failed;
}
