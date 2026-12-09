import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {api,setAccessToken} from '../services/api';
export type UserRole='superadmin'|'admin'|'student';
export type AuthUser={id:number;fullName:string;email:string;phone:string|null;role:UserRole;studentId:number|null};
type Credentials={email:string;password:string};
type Registration=Credentials&{fullName:string;admissionNumber:string;phone?:string;course?:string;studyYear?:number;gender?:'male'|'female'|'unspecified'};
type AuthContextValue={user:AuthUser|null;loading:boolean;login:(credentials:Credentials)=>Promise<void>;register:(data:Registration)=>Promise<void>;logout:()=>Promise<void>;refreshUser:()=>Promise<void>};
const AuthContext=createContext<AuthContextValue|null>(null);
export function AuthProvider({children}:{children:ReactNode}){
 const [user,setUser]=useState<AuthUser|null>(null);const [loading,setLoading]=useState(true);
 const refreshUser=async()=>{const response=await api.post('/auth/refresh');setAccessToken(response.data.accessToken);setUser(response.data.user as AuthUser);};
 useEffect(()=>{let mounted=true;api.post('/auth/refresh').then(response=>{if(mounted){setAccessToken(response.data.accessToken);setUser(response.data.user as AuthUser);}}).catch(()=>{setAccessToken(null);if(mounted)setUser(null);}).finally(()=>{if(mounted)setLoading(false);});return()=>{mounted=false;};},[]);
 const login=async(credentials:Credentials)=>{const response=await api.post('/auth/login',credentials);setAccessToken(response.data.accessToken);setUser(response.data.user as AuthUser);};
 const register=async(data:Registration)=>{const response=await api.post('/auth/register',data);setAccessToken(response.data.accessToken);setUser(response.data.user as AuthUser);};
 const logout=async()=>{try{await api.post('/auth/logout');}finally{setAccessToken(null);setUser(null);}};
 const value=useMemo(()=>({user,loading,login,register,logout,refreshUser}),[user,loading]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error('useAuth must be used inside AuthProvider');return value;}
