import {useEffect,useState} from 'react';
import {Link,useParams} from '@tanstack/react-router';
import {getRideTracking,type RideTrackingStatus} from '@/lib/api/tracking';
import {GeoMap} from '@/components/map/GeoMap';
import {SectionPage} from '@/components/role/SectionPage';
import {Button} from '@/components/ui/button';
import {EMERGENCY_NUMBER,SOS_ENABLED} from '@/lib/features';
export function LivePassengerTracking(){
 const {id}=useParams({from:'/student/_app/track/$id'});
 const [status,setStatus]=useState<RideTrackingStatus|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;let timer:ReturnType<typeof setTimeout>|undefined;async function poll(){try{const data=await getRideTracking(id);if(!live)return;setStatus(data);setError('');if(!['completed','cancelled','expired'].includes(data.rideStatus))timer=setTimeout(()=>void poll(),4000)}catch(e){if(live){setStatus(null);setError(e instanceof Error?e.message:'Tracking unavailable')}}}void poll();return()=>{live=false;clearTimeout(timer)}},[id,revision]);
 const route=status?.route,location=status?.trackingActive?status.location:null;
 return <SectionPage title="Track your ride" subtitle="Driver-shared location for your authorized booking."><div className="space-y-5">{error?<p role="alert" className="text-destructive">{error}</p>:!status?<p>Loading tracking…</p>:<><p>{status.message||status.rideStatus} · {status.isStale?'Location unavailable or stale':'Current location'}</p>{route&&<><h2>{route.source.address} → {route.destination.address}</h2><p>{new Date(route.departureTime).toLocaleString()}</p></>}{(route||location)&&<GeoMap source={route?{lat:route.source.location.coordinates[1],lng:route.source.location.coordinates[0],label:route.source.address}:undefined} destination={route?{lat:route.destination.location.coordinates[1],lng:route.destination.location.coordinates[0],label:route.destination.address}:undefined} driverLocation={location?{lat:location.latitude,lng:location.longitude,label:status.isStale?'Stale location':'Last reported location'}:undefined}/>}<p>Accuracy: {location?.accuracyMeters===undefined?'Unknown':`±${Math.round(location.accuracyMeters)} metres`}</p>{status.secondsSinceUpdate!==undefined&&<p>Updated {status.secondsSinceUpdate} seconds ago</p>}</>}<div className="flex flex-wrap gap-4"><Button onClick={()=>setRevision(v=>v+1)}>Refresh tracking</Button><Link to="/student/messages" className="underline">Ride chat</Link>{SOS_ENABLED?<Link to="/student/sos" className="underline">Emergency SOS</Link>:<a href={`tel:${EMERGENCY_NUMBER}`} className="underline text-rose-600">Call {EMERGENCY_NUMBER}</a>}<Link to="/student/bookings" className="underline">My bookings</Link></div></div></SectionPage>
}
