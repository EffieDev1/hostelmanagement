import axios, { type InternalAxiosRequestConfig } from 'axios';
const baseURL=import.meta.env.VITE_API_URL||'http://localhost:5000/api';
export const api=axios.create({baseURL,withCredentials:true,headers:{'Content-Type':'application/json'}});
let accessToken:string|null=null;
let refreshPromise:Promise<string|null>|null=null;
export function setAccessToken(token:string|null){accessToken=token;}
api.interceptors.request.use((config:InternalAxiosRequestConfig)=>{if(accessToken)config.headers.Authorization='Bearer '+accessToken;return config;});
api.interceptors.response.use(response=>response,async error=>{
 const original=error.config as (InternalAxiosRequestConfig&{_retry?:boolean})|undefined;
 if(error.response?.status!==401||!original||original._retry||String(original.url||'').includes('/auth/'))return Promise.reject(error);
 original._retry=true;
 if(!refreshPromise){refreshPromise=axios.post(baseURL+'/auth/refresh',{}, {withCredentials:true}).then(response=>{const token=response.data.accessToken as string;setAccessToken(token);return token;}).catch(()=>{setAccessToken(null);return null;}).finally(()=>{refreshPromise=null;});}
 const token=await refreshPromise;if(!token)return Promise.reject(error);
 original.headers.Authorization='Bearer '+token;return api(original);
});
