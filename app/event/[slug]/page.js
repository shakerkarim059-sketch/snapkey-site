"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CardTemplatePicker from "../../components/CardTemplatePicker";
import VideoGuestbook from "../../components/VideoGuestbook";
import {CARD_TEMPLATE_OPTIONS,DEFAULT_CARD_TEMPLATE,cardTemplate,isCardTemplate,templateOrderDescription,safeDesignTitle} from "../../../lib/snapkey-templates.mjs";
import { useParams, useSearchParams } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import {siteImage} from "../../../lib/site-images.mjs";
import {makeAlbumZipPart} from "../../../lib/album-zip.mjs";
import {isPrintablePhoto, normalizePhotoIds, selectedPrintPhotos, photoOrderLabel, MAX_PHOTO_ORDER_ITEMS} from "../../../lib/photo-order-selection.mjs";
import {
  SIZE_OPTIONS,
  FRAME_OPTIONS,
  getProductPrice,
  formatEuroFromCent,
} from "../../../lib/pricing";

const LOCAL_LIKE_STORAGE_KEY = "family-photo-liked-map";
const LOCAL_SELECTED_PHOTOS_KEY = "snapkey-selected-photos-map";
const LOCAL_SNAPKEY_ORDER_FORM_KEY = "snapkey-order-form-map";

import { EVENT_FEE_CENTS, SNAPKEY_TYPES, snapkeyCartPrice, snapkeyMinimums, cartMinimumViolations, euro } from "../../../lib/snapkey-pricing.mjs";


const KEY_TYPES = {
  basic: {
    name: SNAPKEY_TYPES.basic.name,
    label: "Für viele Gäste",
    description:
      "Der leichte Einstieg für große Feiern. Klein, praktisch und perfekt, damit jeder Gast Erinnerungen teilen kann.",
    price: SNAPKEY_TYPES.basic.price / 100,
    image: "/nfc-chip.jpg",
    points: ["Tap + QR-Code", "Für viele Gäste", "Günstigste Variante"],
  },
  standard: {
    name: SNAPKEY_TYPES.standard.name,
    label: "Am beliebtesten",
    description:
      "Eine elegante Karte mit persönlichem Design. Perfekt für Tische, Einladungen oder als hochwertiges Gastgeschenk.",
    price: SNAPKEY_TYPES.standard.price / 100,
    image: "/pvc-cards.jpg",
    points: ["Premium Kartenlook", "Persönliches Design", "Für jeden Anlass"],
    featured: true,
  },
  premium: {
    name: SNAPKEY_TYPES.premium.name,
    label: "Als Erinnerung",
    description:
      "Ein natürlicher Holz-Snapkey, der nach dem Event bleibt. Emotional, hochwertig und besonders persönlich.",
    price: SNAPKEY_TYPES.premium.price / 100,
    image: "/wood-keychain.jpg",
    points: ["Natürliches Holz", "Sehr emotional", "Zum Mitnehmen"],
  },
};

const LEGACY_DESIGN_OPTIONS = [
  { id: "elegant", name: "Elegant", icon: "✨", text: "Zeitlos, ruhig und hochwertig" },
  { id: "natural", name: "Natürlich", icon: "🌿", text: "Warm, weich und organisch" },
  { id: "modern", name: "Modern", icon: "◐", text: "Klar, reduziert und frisch" },
  { id: "festive", name: "Feierlich", icon: "🎉", text: "Emotional und besonders" },
  { id: "travel", name: "Reise", icon: "✈️", text: "Für Urlaub, Gruppen & Abenteuer" },
  { id: "custom", name: "Eigenes Design", icon: "🎨", text: "Bild hochladen oder Idee beschreiben" },
];

const MOQ=snapkeyMinimums();
const DESIGN_OPTIONS = [...CARD_TEMPLATE_OPTIONS,...LEGACY_DESIGN_OPTIONS];

export default function EventPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const isSetupMode = searchParams.get("setup") === "true";
  const slug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug;

  const [eventData, setEventData] = useState(null);
  const [retention, setRetention] = useState({state:"legacy",expiresAt:null,exportUntil:null});
  const [extendingAlbum,setExtendingAlbum]=useState(false);
  const [exportingAlbum,setExportingAlbum]=useState(false);
  const [exportStatus,setExportStatus]=useState(null);
  const canInteract=["legacy","active","permanent"].includes(retention.state);
  const exportSnapshot=useRef(null);
  const [eventNotFound, setEventNotFound] = useState(false);

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [photoOrdersAvailable, setPhotoOrdersAvailable] = useState(false);
  const canPreparePhotoOrder = isAuthenticated && !!eventData?.setup_completed && canInteract;
  const [isAdmin, setIsAdmin] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [loginError, setLoginError] = useState("");
const [adminResetEmail, setAdminResetEmail] = useState("");
const [resendingAdminCode, setResendingAdminCode] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [photoLikes, setPhotoLikes] = useState([]);
  const [photoComments, setPhotoComments] = useState([]);

  const [loadingEvent, setLoadingEvent] = useState(true);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [loadingLikes, setLoadingLikes] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [editingEventId, setEditingEventId] = useState(null);
  const [updatingEvent, setUpdatingEvent] = useState(false);
  const [eventEditError,setEventEditError]=useState("");
  const eventEditRef=useRef(null);

  const [likingPhotoId, setLikingPhotoId] = useState(null);
  const [submittingCommentPhotoId, setSubmittingCommentPhotoId] = useState(null);

  const [quantities,setQuantities]=useState({basic:0,standard:25,premium:0});
  const [setupStep,setSetupStep]=useState(1);
  const setupSectionRef=useRef(null);
  const hasCards=Number(quantities.standard)>0;

  const [selectedDesign, setSelectedDesign] = useState(DEFAULT_CARD_TEMPLATE);
  const [designTitle,setDesignTitle]=useState(null);
  const [designDate,setDesignDate]=useState("");
  const activeTemplate=cardTemplate(selectedDesign);
  const needsCustomReference=selectedDesign==="custom"||Boolean(activeTemplate?.photoSlot);
  const [customDesignNote, setCustomDesignNote] = useState("");
  const [customDesignFile, setCustomDesignFile] = useState(null);
  const [wantsDesignConsulting, setWantsDesignConsulting] = useState(false);

  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [caption, setCaption] = useState("");

  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentNames, setCommentNames] = useState({});

  const [selectedYearFilter, setSelectedYearFilter] = useState("all");
  const [selectedMonthFilter, setSelectedMonthFilter] = useState("all");
  const [galleryView,setGalleryView]=useState("grid");

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
const [selectionAlbumId, setSelectionAlbumId] = useState(null);
const [cartOpen, setCartOpen] = useState(false);

  const [photoOrderOptions, setPhotoOrderOptions] = useState({});

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [street, setStreet] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("Deutschland");
  const [orderNote, setOrderNote] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [snapkeyCustomerName, setSnapkeyCustomerName] = useState("");
  const [snapkeyCustomerEmail, setSnapkeyCustomerEmail] = useState("");
  const [snapkeyCustomerPhone, setSnapkeyCustomerPhone] = useState("");
  const [snapkeyStreet, setSnapkeyStreet] = useState("");
  const [snapkeyPostalCode, setSnapkeyPostalCode] = useState("");
  const [snapkeyCity, setSnapkeyCity] = useState("");
  const [snapkeyCountry, setSnapkeyCountry] = useState("Deutschland");
  const [snapkeyOrderNote, setSnapkeyOrderNote] = useState("");
  const [submittingSnapkeyOrder, setSubmittingSnapkeyOrder] = useState(false);

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const customDesignInputRef = useRef(null);
  const galleryRef = useRef(null);
  const cartCloseRef = useRef(null);
  const orderButtonRef = useRef(null);
  const uploadRef = useRef(null);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  useEffect(() => {
    if (!slug) return;
    setSetupStep(1);setEditingEventId(null);setEventEditError("");
    setQuantities({basic:0,standard:25,premium:0});setSelectedDesign(DEFAULT_CARD_TEMPLATE);setDesignTitle(null);setDesignDate("");setCustomDesignFile(null);setCustomDesignNote("");setWantsDesignConsulting(false);
    setIsAuthenticated(false);
    setPhotoOrdersAvailable(false);
    setIsAdmin(false);
    setSelectionAlbumId(null);setSelectedPhotoIds([]);setPhotoOrderOptions({});setCartOpen(false);setLightboxOpen(false);
    setPhotos([]); setPhotoLikes([]); setPhotoComments([]);
    fetchEventBySlug();
  }, [slug]);

  // The delivery form must not leave names, contact details, addresses or
  // custom design notes in persistent browser storage. Clear the legacy form
  // cache and keep new entries only in component state until order submission.
  useEffect(() => {
    if (typeof window !== "undefined") {
      try { window.localStorage.removeItem(LOCAL_SNAPKEY_ORDER_FORM_KEY); } catch {}
    }
    setSnapkeyCustomerName("");
    setSnapkeyCustomerEmail("");
    setSnapkeyCustomerPhone("");
    setSnapkeyStreet("");
    setSnapkeyPostalCode("");
    setSnapkeyCity("");
    setSnapkeyCountry("Deutschland");
    setSnapkeyOrderNote("");
    setCustomDesignNote("");
  }, [slug]);

useEffect(() => {
  if (!eventData?.id || typeof window === "undefined") return;
  const albumId = String(eventData.id);
  let storedIds = [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SELECTED_PHOTOS_KEY);
    storedIds = normalizePhotoIds((raw ? JSON.parse(raw) : {})[albumId]);
  } catch (error) {
    console.error("Gespeicherte Bildauswahl konnte nicht geladen werden:", error);
  }
  setSelectedPhotoIds(storedIds);
  setSelectionAlbumId(albumId);
}, [eventData?.id]);

useEffect(() => {
  if (!eventData?.id || typeof window === "undefined" || selectionAlbumId !== String(eventData.id)) return;
  try {
    const raw = window.localStorage.getItem(LOCAL_SELECTED_PHOTOS_KEY);
    const storedMap = raw ? JSON.parse(raw) : {};
    storedMap[String(eventData.id)] = normalizePhotoIds(selectedPhotoIds);
    window.localStorage.setItem(LOCAL_SELECTED_PHOTOS_KEY, JSON.stringify(storedMap));
  } catch (error) {
    console.error("Bildauswahl konnte nicht gespeichert werden:", error);
  }
}, [selectedPhotoIds, eventData?.id, selectionAlbumId]);

useEffect(() => {
  // Allow the review panel to open, but never start a purchase without it.
  if (!canPreparePhotoOrder) setCartOpen(false);
}, [canPreparePhotoOrder]);

useEffect(() => {
  if (cartOpen) cartCloseRef.current?.focus();
}, [cartOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (cartOpen && e.key === "Escape") {
        closeCart();
        return;
      }

      if (!lightboxOpen) return;

      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") showNextPhoto();
      if (e.key === "ArrowLeft") showPrevPhoto();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, selectedPhotoIndex, cartOpen, photos, submittingOrder]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.style.overflowX = "hidden";
      document.body.style.overflowX = "hidden";
      document.body.style.margin = "0";
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;

    if (cartOpen || lightboxOpen) {
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
    };
  }, [cartOpen, lightboxOpen]);

  async function albumAction(action, fields = {}) {
    const response = await fetch("/api/album-data", {
      method:"POST", headers:{"Content-Type":"application/json"},
      credentials:"same-origin", body:JSON.stringify({slug,action,...fields})
    });
    const data=await response.json();
    if (!response.ok) throw new Error(data.error||"Aktion fehlgeschlagen.");
    return data;
  }

  async function fetchEventBySlug({background=false} = {}) {
    if(!background){setLoadingEvent(true);setEventNotFound(false);}
    try {
      const response=await fetch("/api/album-data?slug="+encodeURIComponent(slug), {cache:"no-store",credentials:"same-origin"});
      if(response.status===401) {
        setIsAuthenticated(false); setPhotoOrdersAvailable(false); setIsAdmin(false);
        setEventData({slug,title:"Gemeinsames Album"});
        setPhotos([]);setPhotoLikes([]);setPhotoComments([]);
        return;
      }
      if(!response.ok){const problem=await response.json().catch(()=>({}));throw new Error(problem.error||"Album konnte nicht geladen werden.");}
      const data=await response.json();
      setEventData(data.event);setRetention(data.retention||{state:"legacy",expiresAt:null,exportUntil:null});if(!background)fillEditForm(data.event);
      setPhotos(data.photos||[]);setPhotoLikes(data.likes||[]);setPhotoComments(data.comments||[]);
      setIsAuthenticated(true);setPhotoOrdersAvailable(data.photoOrdersAvailable===true);setIsAdmin(data.role==="admin");
    } catch (error) {
      setIsAuthenticated(false);setPhotoOrdersAvailable(false);setIsAdmin(false);setPhotos([]);setPhotoLikes([]);setPhotoComments([]);
      setEventData({slug,title:"Gemeinsames Album"});
      setLoginError(error.message);
    } finally {if(!background)setLoadingEvent(false);}
  }
  // Signed media URLs expire after one hour. Refresh while viewing,
  // and after returning from background; never expose storage publicly.
  useEffect(()=>{
    if(!isAuthenticated||!slug)return;
    let last=Date.now();
    const refresh=()=>{
      if(Date.now()-last<40*60*1000||document.visibilityState==="hidden")return;
      last=Date.now();
      void fetchEventBySlug({background:true});
    };
    const timer=setInterval(refresh,45*60*1000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[isAuthenticated,slug]);
  async function extendAlbum(){
    if(!isAdmin||extendingAlbum)return;
    setExtendingAlbum(true);
    try{
      const response=await fetch("/api/create-album-extension",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug})});
      const data=await response.json();
      if(!response.ok||!data.url)throw new Error(data.error||"Verlängerung fehlgeschlagen.");
      const destination=new URL(data.url);
      if(destination.protocol!=="https:"||destination.hostname!=="checkout.stripe.com")throw new Error("Ungültiger Zahlungslink.");
      window.location.assign(data.url);
    }catch(error){alert(error.message);setExtendingAlbum(false);}
  }
  async function downloadAlbumPart(){
    if(!isAdmin||exportingAlbum)return;
    setExportingAlbum(true);
    try{
      const response=await fetch("/api/album-data?slug="+encodeURIComponent(slug),{cache:"no-store",credentials:"same-origin"});
      if(!response.ok)throw new Error("Album konnte nicht zum Download geladen werden.");
      const data=await response.json();
      if(data.role!=="admin"||!data.photos?.length)throw new Error("Keine exportierbaren Fotos vorhanden.");
      if(!exportSnapshot.current||exportSnapshot.current.slug!==slug||exportSnapshot.current.next>=exportSnapshot.current.ids.length){
        exportSnapshot.current={slug,ids:data.photos.map(p=>String(p.id)),next:0,part:1};
      }
      const snap=exportSnapshot.current;
      const byId=new Map(data.photos.map(p=>[String(p.id),p]));
      const items=snap.ids.map(id=>byId.get(id));
      const part=await makeAlbumZipPart(items,snap.next,{onProgress:(done,total)=>setExportStatus({done,total,part:snap.part})});
      const url=URL.createObjectURL(part.blob);
      const link=document.createElement("a");
      link.href=url;link.download="Snapkey-"+slug.replace(/[^a-zA-Z0-9-]/g,"-")+"-Teil-"+snap.part+".zip";
      document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);
      snap.next=part.next;snap.part++;
      setExportStatus({done:snap.next,total:snap.ids.length,part:snap.part});
    }catch(error){alert(error.message);}finally{setExportingAlbum(false);}
  }
  async function fetchPhotosForEvent() { await fetchEventBySlug(); }
  async function fetchAllLikes() { await fetchEventBySlug(); }
  async function fetchAllComments() { await fetchEventBySlug(); }

  async function handleLogin() {
    if (!eventData || !slug) return;
    setLoginError("");

    try {
      const response = await fetch("/api/event-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, password: passwordInput }),
      });

      const result = await response.json();

      if (!response.ok) {
        setLoginError(result.error || "Falsches Passwort. Bitte erneut versuchen.");
        return;
      }

      if (result.role === "admin" || result.role === "guest") {
        setPasswordInput("");
        await fetchEventBySlug();
        return;
      }

      setLoginError("Unbekannte Login-Antwort.");
    } catch (error) {
      console.error("Fehler beim Login:", error);
      setLoginError("Login fehlgeschlagen. Bitte später erneut versuchen.");
    }
  }
  
async function handleResendAdminCode() {
  if (!slug) {
    alert("Event wurde nicht gefunden.");
    return;
  }

  if (!adminResetEmail.trim()) {
    alert("Bitte gib deine E-Mail-Adresse ein.");
    return;
  }

  setResendingAdminCode(true);

  try {
    const response = await fetch("/api/resend-admin-code", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        slug,
        email: adminResetEmail,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.error || "Admin-Code konnte nicht versendet werden.");
      setResendingAdminCode(false);
      return;
    }

    alert(
      result.message ||
        "Falls diese E-Mail zum Event passt, wurde der Admin-Code erneut versendet."
    );

    setAdminResetEmail("");
  } catch (error) {
    console.error("Fehler beim erneuten Senden des Admin-Codes:", error);
    alert("Admin-Code konnte nicht versendet werden.");
  }

  setResendingAdminCode(false);
}
  async function handleLogout() {
    try {
      await fetch("/api/event-logout", { method: "POST" });
    } catch (error) {
      console.error("Fehler beim Logout:", error);
    }

    setIsAuthenticated(false);
    setPhotoOrdersAvailable(false);
    setIsAdmin(false);
    setPasswordInput("");
    setEditingEventId(null);
    setLightboxOpen(false);
    setCartOpen(false);
    setPhotos([]);setPhotoLikes([]);setPhotoComments([]);setEventData({slug,title:"Gemeinsames Album"});
  }

  function fillEditForm(event) {
    setTitle(event.title || "");
    setLocation(event.location || "");
    setCategory(event.category || "");
    setStartDate(event.start_date ? event.start_date.slice(0, 10) : "");
    setEndDate(event.end_date ? event.end_date.slice(0, 10) : "");
    setDescription(event.description || "");
  }

  function startEditingEvent() {
    if (!eventData||!canEditEvent||submittingSnapkeyOrder||updatingEvent) return;
    setEditingEventId(eventData.id);
    setEventEditError("");
    fillEditForm(eventData);
    window.requestAnimationFrame(()=>{
      eventEditRef.current?.scrollIntoView({behavior:"smooth",block:"start"});
      eventEditRef.current?.querySelector("h3")?.focus({preventScroll:true});
    });
  }

  function returnToSetup(){
    if(setupIsActive) window.requestAnimationFrame(()=>{
      const heading=setupSectionRef.current?.querySelector(`[data-setup-step="${setupStep}"] .setup-step-heading`);
      heading?.focus({preventScroll:true});heading?.scrollIntoView({behavior:"smooth",block:"start"});
    });
  }

  function cancelEditingEvent() {
    if(updatingEvent)return;
    setEditingEventId(null);setEventEditError("");
    if (eventData) fillEditForm(eventData);
    returnToSetup();
  }

  async function handleUpdateEvent(e) {
    e.preventDefault();

    if (!editingEventId||!canEditEvent||updatingEvent) return;
    if(!title.trim()){setEventEditError("Bitte gib einen Eventnamen ein.");return;}
    if(startDate&&endDate&&endDate<startDate){setEventEditError("Das Enddatum darf nicht vor dem Startdatum liegen.");return;}
    setEventEditError("");
    setUpdatingEvent(true);

    try {
      const response = await fetch("/api/update-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: editingEventId,
          title,
          location,
          category,
          startDate,
          endDate,
          description,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setEventEditError(result.error || "Ereignis konnte nicht aktualisiert werden.");
        setUpdatingEvent(false);
        return;
      }

      // Do not unmount the checkout form: keep quantities, chosen design,
      // reference file and delivery fields intact while refreshing event metadata.
      await fetchEventBySlug({background:true});
      setEditingEventId(null);
      setEventEditError("");
      returnToSetup();
    } catch (error) {
      console.error("Fehler beim Aktualisieren:", error);
      setEventEditError("Ereignis konnte nicht aktualisiert werden.");
    }

    setUpdatingEvent(false);
  }

  function handleFileSelection(files) {
    const newFiles = Array.from(files || []);

    setSelectedFiles((prev) => {
      const merged = [...prev, ...newFiles];

      return merged.filter(
        (file, index, self) =>
          index ===
          self.findIndex(
            (f) =>
              f.name === file.name &&
              f.size === file.size &&
              f.lastModified === file.lastModified
          )
      );
    });

    if (fileInputRef.current) fileInputRef.current.value = "";
    if (newFiles.length) window.requestAnimationFrame(scrollToUpload);
  }

  function removeSelectedFile(indexToRemove) {
    setSelectedFiles((prev) => prev.filter((_, index) => index !== indexToRemove));
  }

  async function handlePhotoUpload(e) {
    e.preventDefault();

    if (!eventData?.id) {
      alert("Kein Event gefunden.");
      return;
    }

    if (!selectedFiles.length) {
      alert("Bitte zuerst ein oder mehrere Fotos auswählen.");
      return;
    }

    setUploadingPhoto(true);
    let uploadErrorFound = false;

    for (const file of selectedFiles) {
      try {
        const prepared=await albumAction("prepare-upload",{name:file.name,size:file.size,type:file.type});
        const {error}=await supabase.storage.from("photos").uploadToSignedUrl(prepared.path,prepared.token,file,{contentType:file.type,upsert:false});
        if(error) throw error;
        await albumAction("finish-upload",{receipt:prepared.receipt,caption});
      } catch(error) {
        alert("Datei konnte nicht hochgeladen werden: "+(error.message||"Unbekannter Fehler"));
        uploadErrorFound=true;
      }
    }

    if (!uploadErrorFound) {
      alert(
        selectedFiles.length === 1
          ? "Foto erfolgreich hochgeladen."
          : `${selectedFiles.length} Fotos erfolgreich hochgeladen.`
      );
    }

    setSelectedFiles([]);
    setCaption("");

    if (fileInputRef.current) fileInputRef.current.value = "";

    await fetchPhotosForEvent(eventData.id);
    setUploadingPhoto(false);
  }

  async function handleDeletePhoto(photo) {
    if (!isAdmin) return;

    const confirmDelete = window.confirm("Foto wirklich löschen?");
    if (!confirmDelete) return;

    try {
      const response = await fetch("/api/delete-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoId: photo.id }),
      });

      const result = await response.json();

      if (!response.ok) {
        alert(result.error || "Foto konnte nicht gelöscht werden.");
        return;
      }

      await fetchPhotosForEvent(eventData.id);
      await fetchAllLikes();
      await fetchAllComments();
      setSelectedPhotoIds((prev) => prev.filter((id) => id !== photo.id));
      alert("Foto gelöscht.");
    } catch (error) {
      console.error("Fehler beim Löschen:", error);
      alert("Foto konnte nicht gelöscht werden.");
    }
  }

  function getStoredLikeMap() {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(LOCAL_LIKE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function setStoredLikeMap(map) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(LOCAL_LIKE_STORAGE_KEY, JSON.stringify(map));
  }

  function isPhotoLikedByThisBrowser(photoId) {
    const likeMap = getStoredLikeMap();
    return Boolean(likeMap[photoId]?.receipt);
  }

  async function handleToggleLike(photoId) {
    if (eventData?.likes_enabled === false) return;

    setLikingPhotoId(photoId);
    const currentScrollY = typeof window !== "undefined" ? window.scrollY : 0;

    try {
      const likeMap = getStoredLikeMap();
      const existingLikeId = likeMap[photoId];

      if (typeof existingLikeId === "object" && existingLikeId?.receipt) {
        await albumAction("unlike",{photoId,receipt:existingLikeId.receipt});
        delete likeMap[photoId];setStoredLikeMap(likeMap);
      } else {
        const result=await albumAction("like",{photoId});
        likeMap[photoId]={receipt:result.receipt};setStoredLikeMap(likeMap);
      }
      await fetchAllLikes();
    } catch(error) { alert(error.message);
    } finally {
      setLikingPhotoId(null);

      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: currentScrollY, behavior: "auto" });
        });
      }
    }
  }

  async function handleSubmitComment(photoId) {
    if (eventData?.comments_enabled === false) return;

    const commentText = (commentDrafts[photoId] || "").trim();
    const authorName = (commentNames[photoId] || "").trim();

    if (!commentText) {
      alert("Bitte zuerst einen Kommentar eingeben.");
      return;
    }

    setSubmittingCommentPhotoId(photoId);

    try {
      await albumAction("comment",{photoId,author:authorName,comment:commentText});
      setCommentDrafts((prev)=>({...prev,[photoId]:""}));
      await fetchAllComments();
    } catch(error) { alert(error.message); }

    setSubmittingCommentPhotoId(null);
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  async function handleSubmitOrder() {
    if (submittingOrder || !cartOpen || !canPreparePhotoOrder || !photoOrdersAvailable) return;
    if (!eventData?.id) {
      alert("Event nicht gefunden.");
      return;
    }

    if (selectedPhotos.length === 0 || selectedPhotos.length > MAX_PHOTO_ORDER_ITEMS) {
      alert(`Bitte 1 bis ${MAX_PHOTO_ORDER_ITEMS} Fotos auswählen.`);
      return;
    }

    if (!customerName.trim()) {
      alert("Bitte deinen Namen eingeben.");
      return;
    }

    if (!customerEmail.trim()) {
      alert("Bitte deine E-Mail eingeben.");
      return;
    }

    if (!isValidEmail(customerEmail)) {
      alert("Bitte eine gültige E-Mail-Adresse eingeben.");
      return;
    }

    if (!street.trim() || !postalCode.trim() || !city.trim()) {
      alert("Bitte die vollständige Adresse eingeben.");
      return;
    }

    setSubmittingOrder(true);

    try {
      const orderResponse = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: eventData.id,
          customerName,
          customerEmail,
          customerPhone,
          street,
          postalCode,
          city,
          country,
          orderNote,
          expectedTotalCents: totalPriceInCent,
          items: selectedPhotos.map((photo) => {
            const options = photoOrderOptions[photo.id] || {
              printOption: "13x18",
              frameOption: "none",
            };

            return {
              photoId: photo.id,
              printOption: options.printOption,
              frameOption: options.frameOption,
            };
          }),
        }),
      });

      const orderResult = await orderResponse.json();

      if (!orderResponse.ok) {
        alert(orderResult.error || "Bestellung konnte nicht gespeichert werden.");
        setSubmittingOrder(false);
        return;
      }

      if(Number(orderResult?.order?.total_price)!==totalPriceInCent){alert("Der Bestellpreis stimmt nicht überein. Bitte lade die Seite neu.");setSubmittingOrder(false);return;}
      const orderId = orderResult?.order?.id;

      if (!orderId) {
        alert("Bestellung wurde gespeichert, aber keine Bestell-ID gefunden.");
        setSubmittingOrder(false);
        return;
      }

      const checkoutResponse = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });

      const checkoutResult = await checkoutResponse.json();

      if (!checkoutResponse.ok) {
        alert(checkoutResult.error || "Stripe Checkout konnte nicht gestartet werden.");
        setSubmittingOrder(false);
        return;
      }

      if (!checkoutResult.url) {
        alert("Keine Stripe-URL erhalten.");
        setSubmittingOrder(false);
        return;
      }

      window.location.href = checkoutResult.url;
    } catch (error) {
      console.error("Unbekannter Fehler bei der Bestellung:", error);
      alert("Es gab ein Problem beim Starten der Zahlung.");
      setSubmittingOrder(false);
    }
  }

  function chooseDesign(next){
    if(next!==selectedDesign){setCustomDesignFile(null);setCustomDesignNote("");setWantsDesignConsulting(false);}
    setSelectedDesign(next);
  }

  function changeQuantity(key,value) {
    if(value!==""&&(!/^\d+$/.test(String(value))||Number(value)>10000))return;
    if(key==="standard"){
      if(Number(value)>0&&!hasCards&&!isCardTemplate(selectedDesign)&&selectedDesign!=="custom")chooseDesign(DEFAULT_CARD_TEMPLATE);
      if(Number(value)===0&&hasCards&&isCardTemplate(selectedDesign))chooseDesign("modern");
    }
    setQuantities(prev=>({...prev,[key]:value===""?"":Number(value)}));
  }
  function getDesignVariantForOrder() {
    const selected = DESIGN_OPTIONS.find((item) => item.id === selectedDesign);
    const base = selected?.name || "Modern";
    if(activeTemplate) {
      const description=templateOrderDescription(selectedDesign,designTitle??eventData?.title,designDate);
      if(!activeTemplate.photoSlot) return description;
      return [description,customDesignNote.trim()?`Beschreibung: ${customDesignNote.trim()}`:null,customDesignFile?"Referenzbild beigefügt":null,wantsDesignConsulting?"Rücksprache gewünscht":null].filter(Boolean).join(" | ");
    }

    if (selectedDesign !== "custom") {
      return base;
    }

    const parts = ["Eigenes Design"];

    if (customDesignNote.trim()) {
      parts.push(`Beschreibung: ${customDesignNote.trim()}`);
    }

    if (customDesignFile?.name) {
      parts.push("Referenzbild beigefügt");
    }

    if (wantsDesignConsulting) {
      parts.push("Design gemeinsam entwickeln / Rücksprache gewünscht");
    }

    return parts.join(" | ");
  }

  function getSnapkeyOrderNote() {
    const notes = [];

    if (snapkeyOrderNote.trim()) {
      notes.push(snapkeyOrderNote.trim());
    }

    if (needsCustomReference || activeTemplate) {
      notes.push(`Designwunsch: ${getDesignVariantForOrder()}`);
    }

    if (wantsDesignConsulting) {
      notes.push("Bitte Kontakt zur Designabstimmung aufnehmen.");
    }

    return notes.join("\n\n");
  }

  async function handleSubmitSnapkeyOrder() {
    try {
      if (!eventData?.id) {
        alert("Event nicht gefunden.");
        return;
      }

      const requestedQuantities=Object.fromEntries(Object.entries(quantities).map(([key,value])=>[key,Number(value)]));
      const requestedPrice = snapkeyCartPrice(requestedQuantities);
      if (!requestedPrice) {
        alert("Bitte eine gültige Menge wählen.");
        return;
      }

      const violations=cartMinimumViolations(requestedPrice,MOQ.minimums);
      if(violations.length){alert(violations.map(v=>`${KEY_TYPES[v.keyType].name}: mindestens ${v.minimum} Stück`).join("; "));return;}

      if (!snapkeyCustomerName.trim()) {
        alert("Bitte deinen Namen eingeben.");
        return;
      }

      if (!snapkeyCustomerEmail.trim()) {
        alert("Bitte deine E-Mail eingeben.");
        return;
      }

      if (!snapkeyStreet.trim() || !snapkeyPostalCode.trim() || !snapkeyCity.trim()) {
        alert("Bitte die vollständige Adresse eingeben.");
        return;
      }

      if(activeTemplate&&!safeDesignTitle(designTitle??eventData?.title)){alert("Bitte gib einen Aufdruck ein.");return;}
      if(activeTemplate&&!hasCards){alert("Bitte wähle eine passende Variante für deinen Snapkey-Typ.");return;}
      if(activeTemplate?.photoSlot&&!customDesignFile&&!customDesignNote.trim()){alert("Bitte lade ein Foto hoch oder beschreibe deine gewünschte Gestaltung.");return;}
      setSubmittingSnapkeyOrder(true);

      const orderPayload = {
          eventId: eventData.id,
          quantities: requestedQuantities,
          expectedTotalCents: requestedPrice.total,
          designVariant: getDesignVariantForOrder(),
          customerName: snapkeyCustomerName,
          customerEmail: snapkeyCustomerEmail,
          customerPhone: snapkeyCustomerPhone,
          street: snapkeyStreet,
          postalCode: snapkeyPostalCode,
          city: snapkeyCity,
          country: snapkeyCountry,
          orderNote: getSnapkeyOrderNote(),
      };

      let orderBody=JSON.stringify(orderPayload);
      let headers={"Content-Type":"application/json"};
      if(needsCustomReference&&customDesignFile){
        orderBody=new FormData();
        orderBody.append("order",JSON.stringify(orderPayload));
        orderBody.append("reference",customDesignFile);
        headers={};
      }
      const createOrderResponse=await fetch("/api/create-snapkey-order",{method:"POST",headers,body:orderBody});

      const createOrderResult = await createOrderResponse.json();

      if (!createOrderResponse.ok) {
        alert(
          createOrderResult.details ||
            createOrderResult.error ||
            "Snapkey-Bestellung konnte nicht gespeichert werden."
        );
        setSubmittingSnapkeyOrder(false);
        return;
      }

      if (Number(createOrderResult?.order?.total_price) !== requestedPrice.total) {
        alert("Der Bestellpreis stimmt nicht überein. Bitte lade die Seite neu.");
        setSubmittingSnapkeyOrder(false);
        return;
      }
      const orderId = createOrderResult?.order?.id;

      if (!orderId) {
        alert("Keine Bestell-ID erhalten.");
        setSubmittingSnapkeyOrder(false);
        return;
      }

      const checkoutResponse = await fetch("/api/create-snapkey-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });

      const checkoutResult = await checkoutResponse.json();

      if (!checkoutResponse.ok) {
        alert(checkoutResult.error || "Stripe Checkout konnte nicht gestartet werden.");
        setSubmittingSnapkeyOrder(false);
        return;
      }

      if (!checkoutResult.url) {
        alert("Keine Checkout-URL erhalten.");
        setSubmittingSnapkeyOrder(false);
        return;
      }

      window.location.href = checkoutResult.url;
    } catch (error) {
      console.error("Fehler beim Starten der Snapkey-Bestellung:", error);
      alert("Es gab ein Problem beim Starten der Zahlung.");
      setSubmittingSnapkeyOrder(false);
    }
  }

  function formatDate(dateString) {
    if (!dateString) return "Kein Datum";
    return new Date(dateString).toLocaleDateString("de-DE");
  }

  function formatDateTime(dateString) {
    if (!dateString) return "";
    return new Date(dateString).toLocaleString("de-DE");
  }

  function getLikesForPhoto(photoId) {
    return photoLikes.filter((like) => like.photo_id === photoId);
  }

  function getCommentsForPhoto(photoId) {
    return photoComments.filter((comment) => comment.photo_id === photoId);
  }

  function togglePhotoSelection(photoId) {
    if (!canPreparePhotoOrder || submittingOrder) return;
    const id = String(photoId);
    if (!photos.some(photo => String(photo.id) === id && isPrintablePhoto(photo))) return;
    const selected = selectedPhotoIds.includes(id);
    if (!selected && selectedPhotos.length >= MAX_PHOTO_ORDER_ITEMS) {
      alert(`Du kannst bis zu ${MAX_PHOTO_ORDER_ITEMS} Fotos pro Bestellung auswählen.`);
      return;
    }
    setSelectedPhotoIds(prev => {
      const validIds=selectedPrintPhotos(photos,prev).map(photo=>String(photo.id));
      return validIds.includes(id) ? validIds.filter(value=>value!==id) : normalizePhotoIds([...validIds,id]);
    });
    if (selected) {
      setPhotoOrderOptions(current => {
        const updated = {...current}; delete updated[id]; return updated;
      });
    } else {
      setPhotoOrderOptions(current => ({...current, [id]: {printOption: "13x18", frameOption: "none"}}));
    }
  }

  function openPhotoCart() {
    if (!canPreparePhotoOrder || !selectedPhotos.length) return;
    setLightboxOpen(false);
    setCartOpen(true);
  }

  function closeCart() {
    if (submittingOrder) return;
    setCartOpen(false);
    window.requestAnimationFrame(() => orderButtonRef.current?.focus({preventScroll:true}));
  }

  function openLightbox(index) {
    setSelectedPhotoIndex(index);
    setLightboxOpen(true);
  }

  function closeLightbox() {
    setLightboxOpen(false);
  }

  function showNextPhoto() {
    if (!filteredPhotos.length) return;
    setSelectedPhotoIndex((prev) => (prev + 1) % filteredPhotos.length);
  }

  function showPrevPhoto() {
    if (!filteredPhotos.length) return;
    setSelectedPhotoIndex((prev) => (prev - 1 + filteredPhotos.length) % filteredPhotos.length);
  }

  function handleTouchStart(e) {
    touchStartX.current = e.changedTouches[0].clientX;
  }

  function handleTouchEnd(e) {
    touchEndX.current = e.changedTouches[0].clientX;
    const diff = touchStartX.current - touchEndX.current;

    if (diff > 50) showNextPhoto();
    if (diff < -50) showPrevPhoto();
  }

  function goToSetupStep(next) {
    if(next<1||next>3||submittingSnapkeyOrder)return;
    setSetupStep(next);
    window.requestAnimationFrame(()=>{
      const heading=setupSectionRef.current?.querySelector(`[data-setup-step="${next}"] .setup-step-heading`);
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({behavior:"smooth",block:"start"});
    });
  }

  function scrollToUpload() {
    uploadRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function scrollToGallery() {
    galleryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
async function handleShareAlbum() {
  if (!slug) {
    alert("Album-Link wurde nicht gefunden.");
    return;
  }

  try {
    const response = await fetch("/api/event-share-info", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ slug }),
    });

    const result = await response.json();

    if (!response.ok) {
      alert(result.error || "Album konnte nicht geteilt werden.");
      return;
    }

    const shareText = `📸 Willkommen in unserem gemeinsamen Snapkey Album.

Album:
${result.eventUrl}

🔑 Zugangscode:
${result.guestCode}

Hier können alle Gäste Fotos und Videos hochladen und ansehen.`;

    if (navigator.share) {
      await navigator.share({
        title: "Snapkey Album",
        text: shareText,
      });
      return;
    }

    await navigator.clipboard.writeText(shareText);
    alert("Album-Link mit Zugangscode wurde kopiert.");
  } catch (error) {
    console.error("Fehler beim Teilen:", error);
    alert("Album konnte nicht geteilt werden.");
  }
}
  const availableYears = useMemo(() => {
    const years = photos
      .map((photo) => {
        if (!photo.created_at) return null;
        return new Date(photo.created_at).getFullYear();
      })
      .filter(Boolean);

    return [...new Set(years)].sort((a, b) => b - a);
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    return photos.filter((photo) => {
      const photoDate = photo.created_at ? new Date(photo.created_at) : null;
      const photoYear = photoDate ? String(photoDate.getFullYear()) : "";
      const photoMonth = photoDate ? String(photoDate.getMonth() + 1) : "";

      const matchesYear = selectedYearFilter === "all" || photoYear === selectedYearFilter;
      const matchesMonth = selectedMonthFilter === "all" || photoMonth === selectedMonthFilter;

      return matchesYear && matchesMonth;
    });
  }, [photos, selectedYearFilter, selectedMonthFilter]);

  const setupPrice = snapkeyCartPrice(Object.fromEntries(Object.entries(quantities).map(([key,value])=>[key,Number(value)])));

  const minimumViolations=cartMinimumViolations(setupPrice,MOQ.minimums);
  const validSetupQuantity=Boolean(setupPrice)&&minimumViolations.length===0;
  const designStepError=activeTemplate&&!safeDesignTitle(designTitle??eventData?.title)
    ?"Bitte gib einen Aufdruck ein."
    :activeTemplate?.photoSlot&&!customDesignFile&&!customDesignNote.trim()
      ?"Bitte lade dein eigenes Foto hoch oder beschreibe deine gewünschte Gestaltung."
      :"";
  const canEditEvent=isAdmin&&(canInteract||retention.state==="unpaid");
  const setupIsActive=isSetupMode&&canEditEvent;
  const emptySharedAlbum=Boolean(eventData?.setup_completed)&&canInteract&&!loadingPhotos&&photos.length===0;

  const selectedPhotos = selectedPrintPhotos(photos, selectedPhotoIds);
  const hasPhotoOrderSelection = canPreparePhotoOrder && selectedPhotos.length > 0;
  const orderSelectionLabel = photoOrderLabel(selectedPhotos.length);

  const totalPriceInCent = selectedPhotos.reduce((sum, photo) => {
    const options = photoOrderOptions[photo.id] || {
      printOption: "13x18",
      frameOption: "none",
    };

    return sum + (getProductPrice(options.printOption, options.frameOption) || 0);
  }, 0);


  const coverPhoto = photos.length > 0 ? photos[0] : null;
  const currentPhoto = filteredPhotos[selectedPhotoIndex];

  if (loadingEvent) {
    return (
      <main className="event-page">
        <EventStyles />
        <div className="center-card">Album wird geladen...</div>
      </main>
    );
  }

  if (eventNotFound || !eventData) {
    return (
      <main className="event-page">
        <EventStyles />
        <div className="center-card">Dieses Album wurde nicht gefunden.</div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="event-page">
        <EventStyles />

        <section className="login-shell">
          <div className="login-card">
            <div className="brand">getsnapkey</div>
            <div className="eyebrow">Privates Album</div>

            <h1>{eventData.title || "Gemeinsames Album"}</h1>

            <p>
              Gib den Zugangscode ein, um Fotos und Videos dieses Albums zu sehen. Als Gast bleibst du auf diesem Gerät bis zu 30 Tage angemeldet, höchstens bis zum Ablauf des Albums. Falls du den Code vergessen hast, bitte den Gastgeber, den Album-Link mit Zugangscode erneut zu teilen.
            </p>

            <input
              type="password"
              placeholder="Zugangscode eingeben"
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                setLoginError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
              className={loginError ? "input input-error" : "input"}
            />

            {loginError && <div className="error-text">{loginError}</div>}

            <button onClick={handleLogin} className="primary-button">
              Album öffnen
            </button>
              <div className="admin-code-reset-box">
  <div className="admin-code-reset-title">
    Admin-Code vergessen?
  </div>

  <p>
    Gib die E-Mail-Adresse ein, mit der das Album erstellt wurde. Dann senden wir dir den Admin-Code erneut zu.
  </p>

  <input
    type="email"
    placeholder="E-Mail des Erstellers"
    value={adminResetEmail}
    onChange={(e) => setAdminResetEmail(e.target.value)}
    className="input"
  />

  <button
    type="button"
    onClick={handleResendAdminCode}
    disabled={resendingAdminCode}
    className="secondary-button"
  >
    {resendingAdminCode ? "Wird gesendet..." : "Admin-Code erneut senden"}
  </button>
</div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={`event-page${hasPhotoOrderSelection ? " has-photo-order-selection" : ""}${setupIsActive&&!eventData.setup_completed?" setup-in-progress":""}`}>
      <EventStyles />

      <section className="event-shell">
        <header className="album-hero">
          <div className="album-hero-content">
            <div className="brand-row">
              <div className="brand">getsnapkey</div>
              <button type="button" onClick={handleLogout} className="ghost-button">
                Abmelden
              </button>
            </div>

            <div className="hero-badge">
              {isAdmin ? "Adminansicht" : "Gemeinsames Album"}
            </div>

            <h1>
              Alle Erinnerungen.
              <span>Ein gemeinsamer Ort.</span>
            </h1>

            <p className="hero-event-name">{eventData.title}</p>

            <div className="hero-meta">
              <span>{eventData.location || "Kein Ort"}</span>
              <span>{formatDate(eventData.start_date)}</span>
              <span>{photos.length} Foto{photos.length === 1 ? "" : "s"}</span>
            </div>

            <p className="hero-description">
              {eventData.description ||
                "Fotos und Videos von Familie, Freunden und Gästen sammeln – automatisch an einem gemeinsamen Ort."}
            </p>

            {eventData?.setup_completed && canInteract && (
              <div className="hero-actions">
                <button type="button" onClick={emptySharedAlbum?()=>fileInputRef.current?.click():scrollToUpload} className="primary-button">
                  {emptySharedAlbum?"Erstes Foto auswählen":"Fotos hochladen"}
                </button>
<button
  type="button"
  onClick={() => cameraInputRef.current?.click()}
  className="secondary-button"
>
  📷 Kamera öffnen
</button>
<button type="button" onClick={handleShareAlbum} className="secondary-button">
  🔗 Album teilen
</button>
{isAdmin && <a className="secondary-button" href={"/api/event-qr?slug="+encodeURIComponent(slug)}>QR-Code herunterladen</a>}

<button type="button" onClick={scrollToGallery} className="secondary-button">
  Galerie ansehen
</button>
{process.env.NEXT_PUBLIC_SNAPKEY_VIDEO_GUESTBOOK_ENABLED==="true"&&<a href="#video-gaestebuch" className="secondary-button">🎥 Videobotschaft hinterlassen</a>}
              </div>
            )}

            {canEditEvent && !editingEventId && (
              <div className="admin-actions">
                <button type="button" onClick={startEditingEvent} className="small-link-button" disabled={submittingSnapkeyOrder}>
                  {setupIsActive?"← Eventdaten ändern":"Event bearbeiten"}
                </button>
              </div>
            )}
          </div>

          <div className="album-hero-visual">
            {coverPhoto?.signed_url ? (
              <img src={coverPhoto.preview_url || coverPhoto.signed_url} alt="Album Cover" decoding="async" fetchPriority="high" />
            ) : (
              <div className="hero-placeholder">
                <span aria-hidden="true">📸</span>
                {emptySharedAlbum ? <>
                  <strong>Das erste Foto gehört euch.</strong>
                  <small>Wähle ein Foto von deinem Handy oder halte einen Moment direkt mit der Kamera fest. Deine Erinnerungen erscheinen hier für alle angemeldeten Gäste.</small>

                </> : <>
                  <strong>{eventData.setup_completed?"Keine Fotos verfügbar":"Dein Album ist vorbereitet"}</strong>
                  <small>{eventData.setup_completed?"Hier erscheinen die Bilder, sobald sie verfügbar sind.":"Nach der Freischaltung können Gäste Erinnerungen hochladen."}</small>
                </>}
              </div>
            )}
          </div>
        </header>

        {eventData?.setup_completed && (
          <section className="album-overview-card">
            <div className="album-overview-header">
              <div><div className="eyebrow">Album-Speicher</div><h2>{retention.state==="permanent"?"Dauerhaftes Album":retention.state==="active"?"Verfügbar bis "+new Date(retention.expiresAt).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin"}):retention.state==="export-only"?"Laufzeit beendet":retention.state==="archived"?"Album archiviert":retention.state==="unconfigured"?"Laufzeit wird geprüft":"Deine Erinnerungen sichern"}</h2></div>
            </div>
            {retention.state==="export-only"&&<p>Für Gäste geschlossen. Als Admin kannst du noch bis {new Date(retention.exportUntil).toLocaleDateString("de-DE",{timeZone:"Europe/Berlin"})} exportieren oder eine Verlängerung buchen.</p>}
            {retention.state==="archived"&&<p>Die Exportfrist ist beendet. Bitte wende dich bei Fragen an Snapkey.</p>}
            {isAdmin&&["active","export-only"].includes(retention.state)&&<button type="button" className="primary-button" disabled={extendingAlbum} onClick={extendAlbum}>{extendingAlbum?"Wird geöffnet…":"30 Tage verlängern · 4,99 €"}</button>}
            {isAdmin&&photos.length>0&&["legacy","active","permanent","export-only"].includes(retention.state)&&<div style={{marginTop:16}}>
              <button type="button" className="secondary-button" disabled={exportingAlbum} onClick={downloadAlbumPart}>{exportingAlbum?"ZIP wird erstellt…":exportStatus?.done>0&&exportStatus.done<exportStatus.total?"Nächsten ZIP-Teil herunterladen":"Gesamtes Album herunterladen"}</button>
              <p>Originaldateien als ZIP. Große Alben werden in mehrere handliche Teile aufgeteilt.</p>
              {exportStatus&&<p>{exportStatus.done} von {exportStatus.total} Dateien {exportingAlbum?"verarbeitet":"für den Download erstellt"}</p>}
            </div>}
          </section>
        )}

        {!eventData?.setup_completed && !isSetupMode && (
          <section className="locked-card">
            <div>
              <div className="eyebrow">Fast geschafft</div>
              <h2>Dein Album ist vorbereitet.</h2>
              <p>
                Bestelle jetzt deine Snapkeys und schalte das Album für deine Gäste frei.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                window.location.href = `/event/${eventData.slug}?setup=true`;
              }}
              className="primary-button"
            >
              Snapkeys auswählen
            </button>
          </section>
        )}

        {editingEventId && canEditEvent && (
          <form ref={eventEditRef} onSubmit={handleUpdateEvent} className="admin-card event-edit-card">
            <h3 className="section-label" tabIndex={-1}>Eventdaten bearbeiten</h3>
            {setupIsActive&&<p>Deine Snapkey-Auswahl und deine Lieferangaben bleiben erhalten.</p>}

            <input
              type="text"
              placeholder="Titel"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="input"
            />

            <input
              type="text"
              placeholder="Ort"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="input"
            />

            <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
              <option value="">Bitte auswählen</option>
              <option value="Hochzeit">Hochzeit</option>
              <option value="Geburtstag">Geburtstag</option>
              <option value="Familienalbum">Familienalbum</option>
              <option value="Familienfeier">Familienfeier</option>
              <option value="Urlaub">Urlaub</option>
              <option value="Baby / Taufe">Baby / Taufe</option>
              <option value="Taufe">Taufe</option>
              <option value="Jubiläum">Jubiläum</option>
              <option value="Firmenevent">Firmenevent</option>
              <option value="Rückblick">Rückblick</option>
              <option value="Sonstiges">Sonstiges</option>
            </select>

            <div className="form-grid two event-date-grid">
              <label>Startdatum<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" /></label>
              <label>Enddatum (optional)<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input" /></label>
            </div>

            <textarea
              placeholder="Beschreibung"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="textarea"
            />

            {eventEditError&&<p className="error-text" role="alert">{eventEditError}</p>}
            <div className="button-row">
              <button type="submit" disabled={updatingEvent} className="primary-button">
                {updatingEvent ? "Wird gespeichert..." : setupIsActive?"Speichern & zurück zur Bestellung":"Änderungen speichern"}
              </button>

              <button type="button" disabled={updatingEvent} onClick={cancelEditingEvent} className="secondary-button">
                {setupIsActive?"Ohne Änderung zurück":"Abbrechen"}
              </button>
            </div>
          </form>
        )}

        {setupIsActive && (
          <section className="setup-card" ref={setupSectionRef} data-active-step={setupStep} hidden={Boolean(editingEventId)}>
            <div className="setup-hero">
              <div className="eyebrow">Snapkey Setup</div>

              <h2>
                Dein Album ist bereit.
                <span>Jetzt fehlen nur noch deine Snapkeys.</span>
              </h2>

              <p>
                Jeder Snapkey führt direkt zu deinem privaten Album. Für deine Gäste ist er Zugang,
                Erinnerung und persönliches Detail in einem.
              </p>

              {searchParams.get("mail")==="unconfirmed"&&<p className="setup-mail-notice" role="status">Die Bestätigungsmail wurde noch nicht bestätigt. Bewahre deine Zugangscodes auf – du kannst die Einrichtung trotzdem fortsetzen.</p>}
              <nav className="progress-row setup-desktop-progress" aria-label="Bestellschritte bearbeiten">
                <button type="button" onClick={startEditingEvent} disabled={submittingSnapkeyOrder}>← Eventdaten</button>
                {["Snapkeys","Design","Lieferung"].map((label,index)=><button type="button" key={label} onClick={()=>goToSetupStep(index+1)} disabled={submittingSnapkeyOrder}>{index+1}. {label}</button>)}
              </nav>
              <ol className="setup-mobile-progress" aria-label="Bestellfortschritt">
                {["Snapkeys","Design","Lieferung"].map((label,index)=><li key={label} aria-current={setupStep===index+1?"step":undefined} className={setupStep===index+1?"current":setupStep>index+1?"done":""}>{setupStep>index+1?<button type="button" disabled={submittingSnapkeyOrder} onClick={()=>goToSetupStep(index+1)} aria-label={`Zurück zu ${label}`}><span>✓</span>{label}</button>:<><span>{index+1}</span>{label}</>}</li>)}
              </ol>
            </div>

            <div className="setup-layout">
              <div className="setup-main">
                <section className="setup-section" data-setup-step="1">
                  <h3 className="section-label setup-step-heading" tabIndex={-1}>1. Snapkeys kombinieren</h3>

                  <p className="section-help">Wähle die Stückzahl je Variante frei. Alle Snapkeys führen zum selben Album. Nicht benötigte Varianten bleiben auf 0.</p>
                  <div className="snapkey-grid">
                    {Object.entries(KEY_TYPES).map(([key, item]) => (
                      <article key={key} className={`snapkey-card ${Number(quantities[key])>0?"selected":""} ${item.featured?"featured":""}`}>
                        <div className="snapkey-image">
                          <img {...siteImage(item.image)} sizes="(max-width: 680px) 92vw, 30vw" loading="lazy" decoding="async" alt={item.name} />
                          <span>{item.label}</span>
                        </div>

                        <div className="snapkey-body">
                          <div className="snapkey-title-row">
                            <h3>{item.name}</h3>
                            <strong>{euro(SNAPKEY_TYPES[key].price)}</strong>
                          </div>

                          <p>{item.description}</p>

                          <div className="chip-row">
                            {item.points.map((point) => (
                              <span key={point}>{point}</span>
                            ))}
                          </div>
                          <div className="snapkey-quantity-controls">
                            <button type="button" aria-label={`${item.name}: ein Stück weniger`} disabled={Number(quantities[key])===0} onClick={()=>changeQuantity(key,Number(quantities[key])<=MOQ.minimums[key]?0:Number(quantities[key])-1)} className="secondary-button" style={{padding:"9px 14px"}}>−</button>
                            <input type="number" min="0" max="10000" step="1" inputMode="numeric" aria-label={`${item.name} Stückzahl`} className="input" value={quantities[key]} onChange={e=>changeQuantity(key,e.target.value)} onBlur={()=>{if(quantities[key]==="")changeQuantity(key,0)}} style={{minWidth:0,flex:1,textAlign:"center"}}/>
                            <button type="button" aria-label={`${item.name}: ein Stück mehr`} disabled={Number(quantities[key])>=10000} onClick={()=>changeQuantity(key,Number(quantities[key])===0?MOQ.minimums[key]:Number(quantities[key])+1)} className="secondary-button" style={{padding:"9px 14px"}}>+</button>
                          </div>
                          <small className="snapkey-minimum-note">{key==="standard"?`${MOQ.confirmed[key]?"":"Vorläufige "}Mindestbestellmenge: ${MOQ.minimums[key]} Karten. Deine Karten werden individuell für dein Event produziert, daher gibt es eine Mindestauflage.`:MOQ.confirmed[key]?`Mindestbestellmenge: ${MOQ.minimums[key]} Stück. Diese Menge ist für die individuelle Fertigung je Event erforderlich.`:"Mindestmenge wird vor Verkaufsstart bestätigt"}</small>
                          {Number(quantities[key])>0&&Number(quantities[key])<MOQ.minimums[key]&&<p role="alert" style={{color:"#9d2929"}}>{key==="standard"?`Für die individuelle Kartenfertigung benötigen wir mindestens ${MOQ.minimums[key]} Karten. Wähle ${MOQ.minimums[key]} oder mehr oder verzichte auf Karten (0).`:`Für die Fertigung bitte mindestens ${MOQ.minimums[key]} Stück wählen oder diese Variante weglassen (0).`}</p>}
                          <small className="snapkey-subtotal">Zwischensumme: {euro(SNAPKEY_TYPES[key].price*Number(quantities[key]))}</small>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>

                <section className="setup-section" data-setup-step="2">
                  <h3 className="section-label setup-step-heading" tabIndex={-1}>2. Design auswählen</h3>

                  {hasCards && <p className="section-help">Ein gemeinsames Design für alle Karten in dieser Bestellung. Mini und Holz werden passend zum Event in ihrem jeweiligen Format gestaltet.</p>}
                  {hasCards ? <CardTemplatePicker selected={selectedDesign} onSelect={chooseDesign} title={designTitle??safeDesignTitle(eventData?.title)} onTitle={setDesignTitle} date={designDate} onDate={setDesignDate}/> : <p>Mini- und Holz-Snapkeys erhalten eine vereinfachte Gestaltung. Das endgültige Format wird mit dem Motiv abgestimmt.</p>}
                  <div className="design-grid">
                    {(hasCards?LEGACY_DESIGN_OPTIONS.filter(d=>d.id==="custom"):LEGACY_DESIGN_OPTIONS).map((design) => (
                      <button
                        type="button"
                        key={design.id}
                        onClick={() => chooseDesign(design.id)}
                        className={`design-card ${selectedDesign === design.id ? "selected" : ""}`}
                      >
                        <span>{design.icon}</span>
                        <strong>{design.name}</strong>
                        <small>{design.text}</small>
                      </button>
                    ))}
                  </div>

                  {needsCustomReference && (
                    <div className="custom-design-box">
                      <div className="custom-design-upload">
                        <input
                          ref={customDesignInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>2*1024*1024)){alert("Bitte JPG, PNG oder WebP bis 2 MB wählen.");e.target.value="";setCustomDesignFile(null);return;}
                            setCustomDesignFile(file || null);
                          }}
                          style={{ display: "none" }}
                        />

                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => customDesignInputRef.current?.click()}
                        >
                          Bildvorschlag hochladen
                        </button>

                        <p>
                          {customDesignFile
                            ? `Ausgewählt: ${customDesignFile.name}`
                            : "Wähle ein Beispielbild, Logo oder Designvorschlag (JPG, PNG, WebP bis 2 MB). Die Datei wird mit der Bestellung privat übermittelt."}
                        </p>
                      </div>

                      <textarea
                        placeholder="Beschreibe dein Wunschdesign, z. B. goldene Schrift mit Eukalyptus, Firmenlogo auf schwarzem Hintergrund oder Boho-Stil mit Trockenblumen."
                        value={customDesignNote}
                        onChange={(e) => setCustomDesignNote(e.target.value)}
                        rows={4}
                        className="textarea"
                      />

                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={wantsDesignConsulting}
                          onChange={(e) => setWantsDesignConsulting(e.target.checked)}
                        />
                        <span>
                          Ich möchte mein Design gemeinsam besprechen. Bitte kontaktiert mich zur Gestaltung.
                        </span>
                      </label>
                    </div>
                  )}
                </section>

                <section className="setup-section" data-setup-step="3">
                  <h3 className="section-label setup-step-heading" tabIndex={-1}>3. Kontakt & Lieferung</h3>

                  <p className="section-help">
                    Gib hier deine Kontaktdaten und Lieferadresse ein. Danach wirst du sicher zur Zahlung weitergeleitet.
                  </p>

                  <div className="form-grid">
                    <input
                      type="text"
                      placeholder="Vor- und Nachname"
                      value={snapkeyCustomerName}
                      onChange={(e) => setSnapkeyCustomerName(e.target.value)}
                      className="input"
                    />

                    <input
                      type="email"
                      placeholder="E-Mail"
                      value={snapkeyCustomerEmail}
                      onChange={(e) => setSnapkeyCustomerEmail(e.target.value)}
                      className="input"
                    />

                    <input
                      type="text"
                      placeholder="Telefon optional"
                      value={snapkeyCustomerPhone}
                      onChange={(e) => setSnapkeyCustomerPhone(e.target.value)}
                      className="input"
                    />

                    <input
                      type="text"
                      placeholder="Straße und Hausnummer"
                      value={snapkeyStreet}
                      onChange={(e) => setSnapkeyStreet(e.target.value)}
                      className="input"
                    />

                    <input
                      type="text"
                      placeholder="PLZ"
                      value={snapkeyPostalCode}
                      onChange={(e) => setSnapkeyPostalCode(e.target.value)}
                      className="input"
                    />

                    <input
                      type="text"
                      placeholder="Ort"
                      value={snapkeyCity}
                      onChange={(e) => setSnapkeyCity(e.target.value)}
                      className="input"
                    />

                    <input
                      type="text"
                      placeholder="Land"
                      value={snapkeyCountry}
                      onChange={(e) => setSnapkeyCountry(e.target.value)}
                      className="input"
                    />
                  </div>

                  <textarea
                    placeholder="Notiz zur Bestellung optional"
                    value={snapkeyOrderNote}
                    onChange={(e) => setSnapkeyOrderNote(e.target.value)}
                    rows={4}
                    className="textarea snapkey-note-textarea"
                  />
                </section>
              </div>

              <aside className="summary-card" data-setup-summary>
                <div className="summary-title">Deine Bestellung</div>

                <div className="summary-line">
                  <span>Eventseite</span>
                  <strong>{euro(EVENT_FEE_CENTS)}</strong>
                </div>

                {setupPrice?.items.map(item=><div className="summary-line" key={item.keyType}>
                  <span>{KEY_TYPES[item.keyType].name} × {item.quantity}</span>
                  <strong>{euro(item.unitPrice*item.quantity)}</strong>
                </div>)}
                {setupPrice&&<div className="summary-line"><span>Snapkeys gesamt</span><strong>{setupPrice.quantity} Stück</strong></div>}
                {!setupPrice&&<p>Bitte wähle mindestens einen Snapkey (maximal 10.000 Stück insgesamt).</p>}

                <div className="summary-line">
                  <span>Design</span>
                  <strong>
                    {DESIGN_OPTIONS.find((d) => d.id === selectedDesign)?.name || "Modern"}
                  </strong>
                </div>

                <div className="summary-line"><span>Versand innerhalb Deutschlands</span><strong>{setupPrice&&setupPrice.shipping>0?euro(setupPrice.shipping):"Noch nicht festgelegt"}</strong></div>
                <div className="summary-divider" />

                <div className="summary-total">
                  <span>Gesamt</span>
                  <strong>{setupPrice ? euro(setupPrice.total) : "Ungültige Menge"}</strong>
                </div>

                {minimumViolations.length>0&&<p role="alert" style={{color:"#9d2929"}}>Die gewählte Menge liegt unter der Mindestauflage für die individuelle Fertigung. Erhöhe die Stückzahl oder setze die Variante auf 0.</p>}
                <div className="trust-box">
                  <div>✓ Snapkeys führen direkt zum privaten Album</div>
                  <div>✓ Gäste brauchen keine App</div>
                  <div>✓ Persönliches Design möglich</div>
                  <div>✓ Sichere Zahlung über Stripe</div>
                  <div>✓ 30 Tage Speicherung inklusive</div>
                </div>

                <div className="storage-note">
                  {process.env.NEXT_PUBLIC_SNAPKEY_DELIVERY_TERMS ? <p>{process.env.NEXT_PUBLIC_SNAPKEY_DELIVERY_TERMS}</p> : <p>Lieferzeit wird vor Verkaufsstart bekanntgegeben.</p>}
                  30 Tage Speicherzeit sind ab Eventdatum bzw. Eventende oder späterer bezahlter Freischaltung inklusive.
                  Danach jede weitere 30-Tage-Verlängerung einmalig 4,99 €. Kein Abo. ZIP-Download der Originaldateien inklusive.
                </div>

                <div className="setup-review-links">
                  <button type="button" disabled={submittingSnapkeyOrder} onClick={()=>goToSetupStep(1)}>Stückzahlen ändern</button>
                  <button type="button" disabled={submittingSnapkeyOrder} onClick={()=>goToSetupStep(2)}>Design ändern</button>
                  <button type="button" disabled={submittingSnapkeyOrder} onClick={()=>goToSetupStep(3)}>Lieferdaten ändern</button>
                </div>
                <button
                  type="button"
                  disabled={submittingSnapkeyOrder||!setupPrice||minimumViolations.length>0}
                  onClick={handleSubmitSnapkeyOrder}
                  className="primary-button full"
                >
                  {submittingSnapkeyOrder
                    ? "Bestellung wird vorbereitet..."
                    : "Weiter zur Zahlung"}
                </button>
              </aside>
            </div>
            <div className="setup-mobile-navigation" aria-label="Bestellung Schritte">
              <button type="button" className="secondary-button setup-back" disabled={submittingSnapkeyOrder} onClick={()=>setupStep>1?goToSetupStep(setupStep-1):startEditingEvent()}>{setupStep===1?"← Eventdaten":"← Zurück"}</button>
              <div className="setup-mobile-total"><small>Gesamt inkl. Versand</small><strong>{setupPrice?euro(setupPrice.total):"–"}</strong></div>
              {setupStep===1&&<button type="button" className="primary-button" disabled={!validSetupQuantity} onClick={()=>goToSetupStep(2)}>Weiter: Design</button>}
              {setupStep===2&&<button type="button" className="primary-button" disabled={Boolean(designStepError)||!validSetupQuantity} onClick={()=>goToSetupStep(3)}>Weiter: Lieferung</button>}
              {setupStep===3&&<button type="button" className="secondary-button setup-review" onClick={()=>setupSectionRef.current?.querySelector("[data-setup-summary]")?.scrollIntoView({behavior:"smooth",block:"start"})}>Zur Übersicht ↓</button>}
              {setupStep===1&&!validSetupQuantity&&<p role="status" className="setup-nav-hint">{minimumViolations.length?"Bitte beachte die Mindestmengen oben.":"Wähle mindestens einen Snapkey (max. 10.000 Stück)."}</p>}
              {setupStep===2&&designStepError&&<p role="status" className="setup-nav-hint">{designStepError}</p>}
            </div>
          </section>
        )}

        {eventData?.setup_completed&&<VideoGuestbook key={slug+":"+eventData.category} slug={slug} category={eventData.category} isAdmin={isAdmin} canInteract={canInteract} canExport={["legacy","active","permanent","export-only"].includes(retention.state)}/>}
        {eventData?.setup_completed && canInteract && (
          <>
{filteredPhotos.length > 0 && (
  <section className="album-overview-card">
    <div className="album-overview-header">
      <div>
        <div className="eyebrow">Album-Übersicht</div>
        <h2>Alle Momente auf einen Blick</h2>
      </div>

      <span>
        {filteredPhotos.length} Foto{filteredPhotos.length === 1 ? "" : "s"}
      </span>
    </div>

<div className="album-thumb-grid">
  {filteredPhotos.slice(0, 12).map((photo, index) => {
    const isSelected = selectedPhotoIds.includes(String(photo.id));

    return (
      <button
        type="button"
        key={photo.id}
        className={isSelected ? "album-thumb selected" : "album-thumb"}
        onClick={() => openLightbox(index)}
      >
        <img
          src={photo.preview_url || photo.signed_url || undefined}
          loading="lazy" decoding="async"
          alt={photo.caption || `Foto ${index + 1}`}
        />

        {isSelected && <span>✓</span>}
      </button>
    );
  })}
</div>
  </section>
)}
          
            <section ref={uploadRef} className="upload-card">
              <div>
                <div className="eyebrow">Fotos & Videos sammeln</div>
                <h2>Erinnerungen hinzufügen</h2>
                <p>
               Teile Fotos und Videos mit Familie, Freunden und Gästen.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => handleFileSelection(e.target.files)}
                style={{ display: "none" }}
              />
                <input
  ref={cameraInputRef}
  type="file"
  accept="image/*"
  capture="environment"
  onChange={(e) => handleFileSelection(e.target.files)}
  style={{ display: "none" }}
/>

<button
  type="button"
  onClick={() => fileInputRef.current?.click()}
  className="primary-button"
>
  Fotos & Videos auswählen
</button>

              {selectedFiles.length > 0 && (
                <div className="file-list">
                  {selectedFiles.map((file, index) => (
                    <div key={`${file.name}-${file.lastModified}-${index}`} className="file-chip">
                      <img src={URL.createObjectURL(file)} alt={file.name} />

                      <div>
                        <strong>{file.name}</strong>
                        <span>{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                      </div>

                      <button type="button" onClick={() => removeSelectedFile(index)}>
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <input
                type="text"
                placeholder="Gemeinsame Bildbeschreibung optional"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="input"
              />

              <button
                type="submit"
                onClick={handlePhotoUpload}
                disabled={uploadingPhoto||selectedFiles.length===0}
                className="primary-button"
              >
{uploadingPhoto
  ? "Fotos werden hochgeladen..."
  : selectedFiles.length > 0
    ? `${selectedFiles.length} Foto${selectedFiles.length === 1 ? "" : "s"} hochladen`
    : "Fotos hochladen"}
              </button>
            </section>

            {["familienalbum", "album", "rückblick"].includes(
              (eventData.category || "").toLowerCase()
            ) && (
              <section className="filter-card">
                <div className="section-label">Filter</div>

                <div className="form-grid two">
                  <select value={selectedYearFilter} onChange={(e) => setSelectedYearFilter(e.target.value)} className="input">
                    <option value="all">Alle Jahre</option>
                    {availableYears.map((year) => (
                      <option key={year} value={String(year)}>
                        {year}
                      </option>
                    ))}
                  </select>

                  <select value={selectedMonthFilter} onChange={(e) => setSelectedMonthFilter(e.target.value)} className="input">
                    <option value="all">Alle Monate</option>
                    <option value="1">Januar</option>
                    <option value="2">Februar</option>
                    <option value="3">März</option>
                    <option value="4">April</option>
                    <option value="5">Mai</option>
                    <option value="6">Juni</option>
                    <option value="7">Juli</option>
                    <option value="8">August</option>
                    <option value="9">September</option>
                    <option value="10">Oktober</option>
                    <option value="11">November</option>
                    <option value="12">Dezember</option>
                  </select>
                </div>

                <p>{filteredPhotos.length} Foto{filteredPhotos.length === 1 ? "" : "s"} gefunden</p>
              </section>
            )}

            <section ref={galleryRef} className="gallery-section">
              <div className="gallery-header">
                <div>
                  <div className="eyebrow">Gemeinsame Erinnerungen</div>
                  <h2>Galerie</h2>
                  <p>
                    Die besten Momente entstehen oft dann, wenn niemand darauf achtet.
                  </p>
                </div>

                {hasPhotoOrderSelection && <button type="button" className="primary-button" onClick={openPhotoCart}>{orderSelectionLabel}</button>}
              </div>
              {filteredPhotos.some(isPrintablePhoto) && <p className="photo-order-hint">
                <strong>Fotoabzüge:</strong> Wähle mit „+ Druck“ deine Lieblingsfotos aus. Format und Rahmen kannst du in der Bestellübersicht festlegen.
                {!photoOrdersAvailable && <span>Fotobestellungen sind aktuell nicht verfügbar; du kannst deine Auswahl vorbereiten.</span>}
              </p>}

              {loadingPhotos || loadingLikes || loadingComments ? (
                <div className="center-card">Inhalte werden geladen...</div>
              ) : filteredPhotos.length === 0 ? (
                photos.length===0 ? <div className="center-card empty-gallery">
                  <strong>Hier entsteht euer gemeinsames Fotoalbum.</strong>
                  <p>Sei der erste Gast, der eine Erinnerung teilt. Wähle Fotos von deinem Handy oder nutze direkt die Kamera.</p>
                  <button type="button" className="primary-button" onClick={()=>fileInputRef.current?.click()}>Fotos auswählen</button>
                  <button type="button" className="secondary-button" onClick={()=>cameraInputRef.current?.click()}>Kamera öffnen</button>
                </div> : <div className="center-card">Keine Fotos im gewählten Zeitraum. Wähle einen anderen Zeitraum.</div>
              ) : (
                <>
                <div className="gallery-view-switch" aria-label="Galerieansicht"><button type="button" className="secondary-button" aria-pressed={galleryView==="grid"} onClick={()=>setGalleryView("grid")}>Raster · {filteredPhotos.length} Bilder</button><button type="button" className="secondary-button" aria-pressed={galleryView==="details"} onClick={()=>setGalleryView("details")}>Details & Kommentare</button></div>
                {galleryView==="grid"?<div className="instant-grid" aria-label="Alle Fotos">
                  {filteredPhotos.map((photo,index)=>{
                    const selected = selectedPhotoIds.includes(String(photo.id)) && isPrintablePhoto(photo);
                    return <div key={photo.id} className="instant-item">
                      <button type="button" className="instant-tile" onClick={()=>openLightbox(index)} aria-label={`${isPrintablePhoto(photo)?"Foto":"Video"} ${index+1} ansehen`}>
                        {!isPrintablePhoto(photo)?<span className="instant-video">▶ Video</span>:<img src={photo.preview_url||photo.signed_url||undefined} alt={photo.caption||`Foto ${index+1}`} width={480} height={480} loading={index<12?"eager":"lazy"} decoding="async" fetchPriority={index<6?"high":"auto"} onError={e=>{if(photo.preview_url&&photo.signed_url&&e.currentTarget.src!==photo.signed_url)e.currentTarget.src=photo.signed_url}}/>}
                      </button>
                      {isPrintablePhoto(photo) && <button type="button" className={`instant-print-select${selected?" selected":""}`} aria-pressed={selected} aria-label={`Foto ${index+1} ${selected?"aus der Druckauswahl entfernen":"für einen Fotoabzug auswählen"}`} onClick={()=>togglePhotoSelection(photo.id)}>{selected?"✓ Druck":"+ Druck"}</button>}
                    </div>;
                  })}
                </div>:<div className="masonry-grid">
                  {filteredPhotos.map((photo, index) => {
                    const likesForPhoto = getLikesForPhoto(photo.id);
                    const commentsForPhoto = getCommentsForPhoto(photo.id);
                    const likedByThisBrowser = isPhotoLikedByThisBrowser(photo.id);
                    const isSelected = selectedPhotoIds.includes(String(photo.id));

                    return (
                      <article key={photo.id} className={isSelected ? "photo-item selected" : "photo-item"}>
                        <img
                          src={photo.preview_url || photo.signed_url || undefined}
                          loading="lazy" decoding="async"
                          width={400} height={300}
                          alt={photo.caption || photo.file_name || "Foto"}
                          onClick={() => openLightbox(index)}
                        />

                        <div className="photo-overlay-actions">
                          {isPrintablePhoto(photo) && <button type="button" aria-pressed={isSelected} onClick={() => togglePhotoSelection(photo.id)}>
                            {isSelected ? "Für Druck ausgewählt ✓" : "+ Für Druck auswählen"}
                          </button>}

                          <button type="button" onClick={() => openLightbox(index)}>
                            Ansehen
                          </button>

                          {isAdmin && (
                            <button type="button" onClick={() => handleDeletePhoto(photo)}>
                              Löschen
                            </button>
                          )}
                        </div>

                        {(photo.caption || eventData.likes_enabled !== false || eventData.comments_enabled !== false) && (
                          <div className="photo-info">
                            {photo.caption && <p>{photo.caption}</p>}

                            {eventData.likes_enabled !== false && (
                              <button
                                type="button"
                                onClick={() => handleToggleLike(photo.id)}
                                disabled={likingPhotoId === photo.id}
                                className={likedByThisBrowser ? "like-button active" : "like-button"}
                              >
                                ♥ {likesForPhoto.length}
                              </button>
                            )}

                            {eventData.comments_enabled !== false && (
                              <details>
                                <summary>{commentsForPhoto.length} Kommentar{commentsForPhoto.length === 1 ? "" : "e"}</summary>

                                <div className="comment-list">
                                  {commentsForPhoto.map((comment) => (
                                    <div key={comment.id} className="comment-item">
                                      <strong>{comment.author_name || "Unbekannt"}</strong>
                                      <p>{comment.comment_text}</p>
                                      <small>{formatDateTime(comment.created_at)}</small>
                                    </div>
                                  ))}
                                </div>

                                <div className="comment-form">
                                  <input
                                    type="text"
                                    placeholder="Dein Name"
                                    value={commentNames[photo.id] || ""}
                                    onChange={(e) =>
                                      setCommentNames((prev) => ({
                                        ...prev,
                                        [photo.id]: e.target.value,
                                      }))
                                    }
                                    className="input"
                                  />

                                  <textarea
                                    placeholder="Kommentar schreiben"
                                    value={commentDrafts[photo.id] || ""}
                                    onChange={(e) =>
                                      setCommentDrafts((prev) => ({
                                        ...prev,
                                        [photo.id]: e.target.value,
                                      }))
                                    }
                                    className="textarea"
                                    rows={3}
                                  />

                                  <button
                                    type="button"
                                    onClick={() => handleSubmitComment(photo.id)}
                                    disabled={submittingCommentPhotoId === photo.id}
                                    className="secondary-button"
                                  >
                                    Kommentieren
                                  </button>
                                </div>
                              </details>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>}
                </>
              )}
            </section>
          </>
        )}
      </section>

      {hasPhotoOrderSelection && !cartOpen && !lightboxOpen && <aside className="photo-order-bar" aria-label="Ausgewählte Fotoabzüge">
        <div className="photo-order-bar-summary" aria-live="polite">
          <strong>{selectedPhotos.length} Foto{selectedPhotos.length===1?"":"s"} ausgewählt</strong>
          <span>{photoOrdersAvailable ? "Format und Rahmen im nächsten Schritt" : "Auswahl ansehen · Bestellung derzeit nicht verfügbar"}</span>
        </div>
        <button ref={orderButtonRef} type="button" className="primary-button" onClick={openPhotoCart}>{orderSelectionLabel}</button>
      </aside>}

      {cartOpen && canPreparePhotoOrder && (
        <div className="cart-backdrop" onClick={closeCart}>
          <div className="cart-panel" role="dialog" aria-modal="true" aria-labelledby="photo-order-heading" onClick={(e) => e.stopPropagation()}>
            <div className="cart-handle" />

            <div className="cart-header">
              <h3 id="photo-order-heading">Deine Fotoabzüge</h3>
              <button ref={cartCloseRef} type="button" disabled={submittingOrder} aria-label="Bestellübersicht schließen" onClick={closeCart}>
                ✕
              </button>
            </div>

            {selectedPhotos.length === 0 ? (
              <div className="center-card">Keine Bilder ausgewählt.</div>
            ) : (
              <>
                {!photoOrdersAvailable && <p className="photo-order-hint" role="status">Fotobestellungen sind aktuell nicht verfügbar. Du kannst deine Auswahl und Formate vorbereiten; es wird nichts bestellt oder bezahlt.</p>}
                <div className="cart-grid">
                  {selectedPhotos.map((photo) => {
                    const options = photoOrderOptions[photo.id] || {
                      printOption: "13x18",
                      frameOption: "none",
                    };

                    const itemPriceInCent =
                      getProductPrice(options.printOption, options.frameOption) || 0;

                    return (
                      <article key={photo.id} className="cart-photo-card">
                        <img
                          src={photo.preview_url || photo.signed_url || undefined}
                          loading="lazy" decoding="async"
                          alt={photo.caption || photo.file_name || "Foto"}
                        />

                        <div>
                          <strong>{photo.caption || photo.file_name || "Ausgewähltes Foto"}</strong>

                          <label>Format</label>
                          <select
                            value={options.printOption}
                            onChange={(e) =>
                              setPhotoOrderOptions((prev) => ({
                                ...prev,
                                [photo.id]: {
                                  printOption: "13x18", frameOption: "none", ...(prev[photo.id] || {}),
                                  printOption: e.target.value,
                                },
                              }))
                            }
                            className="input"
                          >
                            {SIZE_OPTIONS.map((option) => {
                              const price =
                                getProductPrice(option.value, options.frameOption) || 0;

                              return (
                                <option key={option.value} value={option.value}>
                                  {option.label} • {formatEuroFromCent(price)} €
                                </option>
                              );
                            })}
                          </select>

                          <label>Rahmen</label>
                          <select
                            value={options.frameOption}
                            onChange={(e) =>
                              setPhotoOrderOptions((prev) => ({
                                ...prev,
                                [photo.id]: {
                                  printOption: "13x18", frameOption: "none", ...(prev[photo.id] || {}),
                                  frameOption: e.target.value,
                                },
                              }))
                            }
                            className="input"
                          >
                            {Object.entries(FRAME_OPTIONS).map(([value, option]) => (
                              <option key={value} value={value}>
                                {option.label} • {formatEuroFromCent(option.price)} €
                              </option>
                            ))}
                          </select>

                          <div className="cart-item-price">
                            {euro(itemPriceInCent)}
                          </div>

                          <button type="button" onClick={() => togglePhotoSelection(photo.id)} className="danger-button">
                            Entfernen
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {photoOrdersAvailable && <section className="cart-order-card">
                  <h4>Erinnerungen bestellen</h4>
                  <p>
                    Gib hier deine Kontaktdaten und Lieferadresse ein. Deine ausgewählten Bilder werden mit Format- und Rahmenoptionen gespeichert.
                  </p>

                  <div className="form-grid">
                    <input type="text" placeholder="Vor- und Nachname" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="input" />
                    <input type="email" placeholder="E-Mail" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="input" />
                    <input type="text" placeholder="Telefon optional" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="input" />
                    <input type="text" placeholder="Straße und Hausnummer" value={street} onChange={(e) => setStreet(e.target.value)} className="input" />
                    <input type="text" placeholder="PLZ" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} className="input" />
                    <input type="text" placeholder="Ort" value={city} onChange={(e) => setCity(e.target.value)} className="input" />
                    <input type="text" placeholder="Land" value={country} onChange={(e) => setCountry(e.target.value)} className="input" />
                  </div>

                  <textarea
                    placeholder="Notiz zur Bestellung optional"
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    rows={4}
                    className="textarea"
                  />
                </section>}

                <div className="cart-footer">
                  <div>
                    <small>{selectedPhotos.length} Foto{selectedPhotos.length === 1 ? "" : "s"} ausgewählt</small>
                    <strong>{euro(totalPriceInCent)}</strong>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitOrder}
                    disabled={submittingOrder || !photoOrdersAvailable}
                    className="primary-button"
                  >
                    {submittingOrder ? "Bestellung wird vorbereitet..." : photoOrdersAvailable ? "Weiter zur sicheren Zahlung" : "Bestellung derzeit nicht verfügbar"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {lightboxOpen && !cartOpen && currentPhoto && (
        <div className="lightbox-backdrop" onClick={closeLightbox}>
          <div
            className="lightbox-content"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <button type="button" className="lightbox-close" onClick={closeLightbox}>
              ✕
            </button>

            {filteredPhotos.length > 1 && (
              <>
                <button type="button" className="lightbox-nav left" onClick={showPrevPhoto}>
                  ‹
                </button>

                <button type="button" className="lightbox-nav right" onClick={showNextPhoto}>
                  ›
                </button>
              </>
            )}

            {/\.(mp4|mov|webm|m4v)$/i.test(currentPhoto.file_name||"")?<video controls playsInline preload="metadata" src={currentPhoto.signed_url||undefined} style={{maxWidth:"100%",maxHeight:"75vh"}}/>:<img
              src={currentPhoto?.signed_url || ""}
              alt={currentPhoto.caption || currentPhoto.file_name || "Foto"}
            />}

<div className="lightbox-footer">
  <span>{selectedPhotoIndex + 1} / {filteredPhotos.length}</span>

  {currentPhoto.caption && <p>{currentPhoto.caption}</p>}

  {canPreparePhotoOrder && isPrintablePhoto(currentPhoto) && <button
    type="button"
    aria-pressed={selectedPhotoIds.includes(String(currentPhoto.id))}
    className="secondary-button lightbox-select-button"
    onClick={() => togglePhotoSelection(currentPhoto.id)}
  >
    {selectedPhotoIds.includes(String(currentPhoto.id)) ? "Für Druck ausgewählt ✓ · Entfernen" : "+ Foto für Druck auswählen"}
  </button>}
  {hasPhotoOrderSelection && <button type="button" className="primary-button lightbox-order-button" onClick={openPhotoCart}>{orderSelectionLabel}</button>}
</div>
          </div>
        </div>
      )}
    </main>
  );
}

function EventStyles() {
  return (
    <style jsx global>{`


      :root {
        --bg: #faf8f5;
        --surface: #ffffff;
        --surface-elevated: #fffefe;
        --accent: #1a1612;
        --accent-soft: #2d251f;
        --text: #1a1612;
        --text-secondary: #6b5f54;
        --text-muted: #9a8d82;
        --border: #ebe5dd;
        --border-hover: #d4cbc0;
        --warm: #f5efe7;
        --warm-deep: #ebe2d5;
        --gold: #c9a76c;
        --gold-soft: #e8d9bb;
        --danger: #b42318;
      }

      * {
        box-sizing: border-box;
      }

      html {
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }

      body {
        margin: 0;
        background: var(--bg);
        color: var(--text);
        font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        line-height: 1.6;
      }

      button,
      input,
      textarea,
      select {
        font: inherit;
      }

      button {
        cursor: pointer;
      }

      .event-page {
        min-height: 100vh;
        background:
          radial-gradient(circle at top right, rgba(201, 167, 108, 0.14), transparent 36%),
          linear-gradient(180deg, #faf8f5 0%, #ffffff 100%);
        padding: 24px 14px 120px;
      }

      .event-shell {
        width: min(1180px, 100%);
        margin: 0 auto;
        display: grid;
        gap: 28px;
      }

      .brand {
        font-size: 25px;
        font-weight: 800;
        letter-spacing: -0.04em;
        color: var(--accent);
      }

      .brand-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 30px;
      }

      .eyebrow,
      .section-label {
        display: inline-flex;
        width: fit-content;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: var(--gold);
      }

      .album-hero {
        display: grid;
        gap: 22px;
        padding: 22px;
        border: 1px solid var(--border);
        border-radius: 34px;
        background: rgba(255, 255, 255, 0.88);
        box-shadow: 0 28px 80px rgba(26, 22, 18, 0.1);
        overflow: hidden;
      }

      .album-hero-content {
        display: flex;
        flex-direction: column;
        justify-content: center;
      }

      .hero-badge {
        display: inline-flex;
        width: fit-content;
        padding: 8px 14px;
        margin-bottom: 18px;
        border-radius: 999px;
        background: var(--warm);
        border: 1px solid var(--border);
        color: var(--text-secondary);
        font-size: 13px;
        font-weight: 800;
      }

      .album-hero h1 {
        margin: 0;
        font-size: clamp(40px, 7vw, 72px);
        line-height: 1.02;
        letter-spacing: -0.06em;
        font-weight: 800;
        color: var(--accent);
      }

      .album-hero h1 span {
        display: block;
        background: linear-gradient(135deg, var(--gold) 0%, #a88a4a 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
      }

      .hero-event-name {
        margin: 20px 0 0;
        font-size: 20px;
        font-weight: 800;
        color: var(--accent);
      }

      .hero-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 16px;
      }

      .hero-meta span {
        padding: 8px 12px;
        border-radius: 999px;
        background: var(--warm);
        border: 1px solid var(--border);
        color: var(--text-secondary);
        font-size: 13px;
        font-weight: 700;
      }

      .hero-description {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        max-width: 600px;
        margin: 20px 0 0;
        color: var(--text-secondary);
        font-size: 16px;
        line-height: 1.75;
      }

      .hero-actions,
      .button-row,
      .admin-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 28px;
      }

      .album-hero-visual {
        min-height: 280px;
        border-radius: 28px;
        overflow: hidden;
        background: var(--warm);
        border: 1px solid var(--border);
      }

      .album-hero-visual img {
        width: 100%;
        height: 100%;
        min-height: 280px;
        display: block;
        object-fit: cover;
      }

      .hero-placeholder {
        height: 100%;
        min-height: 280px;
        display: grid;
        place-items: center;
        text-align: center;
        padding: 32px;
        color: var(--text-secondary);
      }

      .hero-placeholder span {
        font-size: 42px;
      }

      .hero-placeholder strong {
        display: block;
        margin-top: 8px;
        color: var(--accent);
        font-size: 20px;
      }

      .hero-placeholder small {
        display: block;
        max-width: 300px;
        margin-top: 4px;
      }

      .primary-button,
      .secondary-button,
      .ghost-button,
      .small-link-button,
      .danger-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 52px;
        padding: 0 22px;
        border-radius: 999px;
        border: none;
        font-size: 15px;
        font-weight: 800;
        text-decoration: none;
        transition: all 0.22s ease;
      }

      .primary-button {
        background: var(--accent);
        color: #fff;
        box-shadow: 0 12px 34px rgba(26, 22, 18, 0.18);
      }

      .primary-button:hover {
        background: var(--accent-soft);
        transform: translateY(-2px);
      }

      .primary-button:disabled {
        opacity: 0.65;
        cursor: not-allowed;
        transform: none;
      }

      .primary-button.full {
        width: 100%;
      }

      .secondary-button,
      .ghost-button,
      .small-link-button {
        background: #fff;
        color: var(--accent);
        border: 1px solid var(--border);
      }

      .secondary-button:hover,
      .ghost-button:hover,
      .small-link-button:hover {
        background: var(--warm);
      }

      .secondary-button.disabled {
        opacity: 0.55;
      }

      .danger-button {
        min-height: 42px;
        background: #fee4e2;
        color: var(--danger);
      }

      .locked-card,
      .admin-card,
      .upload-card,
      .filter-card,
      .gallery-section,
      .setup-card {
        border: 1px solid var(--border);
        border-radius: 30px;
        background: rgba(255, 255, 255, 0.92);
        box-shadow: 0 20px 60px rgba(26, 22, 18, 0.07);
      }

      .locked-card {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 20px;
        padding: 26px;
        flex-wrap: wrap;
      }

      .locked-card h2,
      .upload-card h2,
      .gallery-section h2 {
        margin: 8px 0 0;
        font-size: clamp(26px, 4vw, 38px);
        line-height: 1.1;
        letter-spacing: -0.045em;
        color: var(--accent);
      }

      .locked-card p,
      .upload-card p,
      .gallery-section p,
      .section-help {
        margin: 10px 0 0;
        color: var(--text-secondary);
      }

      .setup-card {
        padding: 18px;
        background:
          radial-gradient(circle at top right, rgba(201, 167, 108, 0.12), transparent 34%),
          rgba(255,255,255,0.92);
      }

      .setup-hero {
        padding: 28px;
        border-radius: 26px;
        background: var(--surface);
        border: 1px solid var(--border);
      }

      .setup-hero h2 {
        margin: 14px 0 0;
        font-size: clamp(34px, 6vw, 56px);
        line-height: 1.05;
        letter-spacing: -0.06em;
        color: var(--accent);
      }

      .setup-hero h2 span {
        display: block;
        background: linear-gradient(135deg, var(--gold) 0%, #a88a4a 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
      }

      .setup-hero p {
        max-width: 760px;
        margin: 18px 0 0;
        color: var(--text-secondary);
        font-size: 16px;
        line-height: 1.75;
      }

      .progress-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 24px;
      }

      .progress-row span {
        padding: 9px 12px;
        border-radius: 999px;
        background: var(--warm);
        border: 1px solid var(--border);
        color: var(--text-secondary);
        font-size: 13px;
        font-weight: 800;
      }

      .progress-row span.active {
        background: var(--accent);
        color: #fff;
      }

      .setup-layout {
        display: grid;
        gap: 20px;
        margin-top: 20px;
      }

      .setup-main {
        display: grid;
        gap: 18px;
      }

      .setup-section,
      .summary-card {
        padding: 22px;
        border-radius: 26px;
        background: var(--surface);
        border: 1px solid var(--border);
      }

      .snapkey-grid,
      .design-grid {
        display: grid;
        gap: 14px;
        margin-top: 16px;
      }

      .snapkey-card {
        padding: 0;
        text-align: left;
        background: #fff;
        border: 1px solid var(--border);
        border-radius: 24px;
        overflow: hidden;
        transition: all 0.25s ease;
      }

      .snapkey-card:hover,
      .snapkey-card.selected {
        transform: translateY(-3px);
        border-color: var(--accent);
        box-shadow: 0 18px 48px rgba(26, 22, 18, 0.1);
      }

      .snapkey-card.featured {
        box-shadow: 0 0 0 1px var(--gold-soft);
      }

      .snapkey-image {
        position: relative;
        aspect-ratio: 4 / 3;
        background: var(--warm);
        overflow: hidden;
      }

      .snapkey-image img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }

      .snapkey-image span {
        position: absolute;
        top: 14px;
        left: 14px;
        padding: 7px 12px;
        border-radius: 999px;
        background: var(--gold);
        color: #fff;
        font-size: 12px;
        font-weight: 800;
      }

      .snapkey-body {
        padding: 18px;
      }

      .snapkey-title-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: flex-start;
      }

      .snapkey-title-row h3 {
        margin: 0;
        font-size: 20px;
        letter-spacing: -0.03em;
      }

      .snapkey-title-row strong {
        padding: 6px 10px;
        border-radius: 999px;
        background: var(--warm);
        font-size: 13px;
      }

      .snapkey-body p {
        margin: 10px 0 0;
        color: var(--text-secondary);
        font-size: 14px;
        line-height: 1.65;
      }

      .chip-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 14px;
      }

      .chip-row span {
        padding: 6px 10px;
        border-radius: 999px;
        background: var(--warm);
        color: var(--text-secondary);
        font-size: 12px;
        font-weight: 700;
      }

      .design-card {
        display: grid;
        gap: 6px;
        text-align: left;
        padding: 16px;
        border-radius: 20px;
        background: #fff;
        border: 1px solid var(--border);
        transition: all 0.22s ease;
      }

      .design-card span {
        width: 44px;
        height: 44px;
        display: grid;
        place-items: center;
        border-radius: 16px;
        background: var(--warm);
        font-size: 22px;
      }

      .design-card strong {
        color: var(--accent);
      }

      .design-card small {
        color: var(--text-secondary);
        line-height: 1.4;
      }

      .design-card.selected {
        border-color: var(--accent);
        box-shadow: 0 12px 34px rgba(26,22,18,0.08);
        transform: translateY(-2px);
      }

      .custom-design-box {
        display: grid;
        gap: 14px;
        margin-top: 16px;
        padding: 18px;
        border-radius: 22px;
        background: var(--warm);
        border: 1px solid var(--border);
      }

      .custom-design-upload {
        display: grid;
        gap: 8px;
      }

      .custom-design-upload p {
        margin: 0;
        color: var(--text-secondary);
        font-size: 13px;
      }

      .checkbox-row {
        display: flex;
        gap: 10px;
        align-items: flex-start;
        color: var(--text-secondary);
        font-size: 14px;
        line-height: 1.5;
      }

      .checkbox-row input {
        margin-top: 4px;
      }

      .quantity-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 16px;
      }

      .quantity-button {
        min-width: 112px;
        min-height: 58px;
        padding: 10px 16px;
        border-radius: 18px;
        border: 1px solid var(--border);
        background: #fff;
        color: var(--accent);
        font-weight: 800;
      }

      .quantity-button small {
        display: block;
        color: var(--gold);
        font-size: 11px;
        margin-top: 2px;
      }

      .quantity-button.active {
        background: var(--accent);
        color: #fff;
        border-color: var(--accent);
      }

      .input,
      .textarea,
      select {
        width: 100%;
        padding: 15px 16px;
        border-radius: 16px;
        border: 1px solid var(--border);
        background: #fff;
        color: var(--text);
        font-size: 15px;
        outline: none;
        transition: all 0.2s ease;
      }

      .textarea {
        resize: vertical;
        min-height: 96px;
      }

      .input:focus,
      .textarea:focus,
      select:focus {
        border-color: var(--gold);
        box-shadow: 0 0 0 4px rgba(201, 167, 108, 0.14);
      }

      .input-error {
        border-color: #dc2626;
        background: #fef2f2;
      }

      .error-text {
        color: #dc2626;
        font-size: 14px;
        font-weight: 700;
      }

      .form-grid {
        display: grid;
        gap: 12px;
        margin-top: 16px;
      }

      .form-grid.two {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .event-date-grid { min-width: 0; }
      .event-date-grid label { display: grid; gap: 6px; min-width: 0; font-size: 13px; }
      .event-date-grid input { box-sizing: border-box; min-width: 0; max-width: 100%; }
      @media (max-width: 680px) { .form-grid.two.event-date-grid { grid-template-columns: minmax(0, 1fr); } }

      .summary-card {
        position: sticky;
        top: 20px;
        align-self: start;
        display: grid;
        gap: 14px;
        box-shadow: 0 22px 70px rgba(26, 22, 18, 0.09);
      }

      .summary-title {
        font-size: 22px;
        font-weight: 800;
        letter-spacing: -0.03em;
      }

      .summary-line {
        display: flex;
        justify-content: space-between;
        gap: 14px;
        color: var(--text-secondary);
        font-size: 14px;
      }

      .summary-line strong {
        color: var(--accent);
      }

      .summary-divider {
        height: 1px;
        background: var(--border);
        margin: 4px 0;
      }

      .summary-total {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 14px;
      }

      .summary-total span {
        font-weight: 800;
      }

      .summary-total strong {
        font-size: 34px;
        letter-spacing: -0.05em;
        color: var(--accent);
      }

      .trust-box {
        display: grid;
        gap: 8px;
        padding: 16px;
        border-radius: 20px;
        background: var(--warm);
        border: 1px solid var(--border);
      }

      .trust-box div {
        font-size: 13px;
        color: var(--accent);
        font-weight: 700;
      }

      .storage-note {
        color: var(--text-muted);
        font-size: 12px;
        line-height: 1.55;
        text-align: center;
      }

      .admin-card,
      .upload-card,
      .filter-card,
      .gallery-section {
        padding: 24px;
      }

      .upload-card {
        display: grid;
        gap: 16px;
      }

      .upload-picker {
        display: grid;
        justify-items: center;
        gap: 10px;
        padding: 30px 18px;
        border: 1.5px dashed var(--border-hover);
        border-radius: 26px;
        background: var(--warm);
        text-align: center;
        cursor: pointer;
      }

      .upload-icon {
        width: 58px;
        height: 58px;
        display: grid;
        place-items: center;
        border-radius: 18px;
        background: var(--accent);
        color: #fff;
        font-size: 28px;
        font-weight: 800;
        box-shadow: 0 12px 28px rgba(26, 22, 18, 0.16);
      }

      .upload-picker span {
        color: var(--text-secondary);
        font-size: 14px;
      }

      .file-list {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .file-chip {
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: 100%;
        padding: 10px;
        border-radius: 16px;
        background: var(--warm);
        border: 1px solid var(--border);
      }

      .file-chip img {
        width: 52px;
        height: 52px;
        object-fit: cover;
        border-radius: 12px;
      }

      .file-chip div {
        display: grid;
        min-width: 0;
      }

      .file-chip strong {
        max-width: 180px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
      }

      .file-chip span {
        color: var(--text-muted);
        font-size: 12px;
      }

      .file-chip button {
        width: 30px;
        height: 30px;
        border-radius: 999px;
        border: none;
        background: var(--accent);
        color: #fff;
        font-weight: 800;
      }

      .filter-card p {
        margin: 10px 0 0;
        color: var(--text-secondary);
      }

      .gallery-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 18px;
        flex-wrap: wrap;
        margin-bottom: 26px;
      }

      .gallery-view-switch{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 15px}.gallery-view-switch button{width:auto}.gallery-view-switch button[aria-pressed=true]{color:white;background:var(--accent);border-color:var(--accent)}
      .instant-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;min-width:0}.instant-tile{position:relative;display:block;padding:0;border:0;border-radius:4px;overflow:hidden;aspect-ratio:1/1;min-width:0;background:#e8e1d8;cursor:zoom-in}.instant-tile img{width:100%;height:100%;display:block;object-fit:cover}.instant-video{display:grid;place-items:center;height:100%;font-size:12px;color:var(--accent)}.instant-selected{position:absolute;top:5px;right:5px;color:white;background:var(--accent);width:22px;height:22px;border-radius:50%;display:grid;place-items:center}.instant-tile:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
      @media(min-width:680px){.instant-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}}@media(min-width:1050px){.instant-grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}}
      .masonry-grid {
        column-count: 1;
        column-gap: 16px;
      }

      .photo-item {
        display: inline-block;
        width: 100%;
        margin: 0 0 16px;
        position: relative;
        break-inside: avoid;
        border-radius: 24px;
        overflow: hidden;
        background: #fff;
        border: 1px solid var(--border);
        box-shadow: 0 8px 22px rgba(26, 22, 18, 0.05);
      }

      .gallery-more {
        text-align: center;
        padding: 18px 0;
      }

      .photo-item.selected {
        box-shadow: 0 0 0 3px var(--gold), 0 12px 32px rgba(26, 22, 18, 0.08);
      }

      .photo-item > img {
        width: 100%;
        height: auto;
        aspect-ratio: auto 4 / 3;
        display: block;
        cursor: zoom-in;
      }

      .photo-overlay-actions {
        position: absolute;
        top: 12px;
        left: 12px;
        right: 12px;
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        opacity: 0;
        transform: translateY(6px);
        transition: all 0.2s ease;
      }

      .photo-item:hover .photo-overlay-actions {
        opacity: 1;
        transform: translateY(0);
      }

      .photo-overlay-actions button {
        min-height: 34px;
        padding: 0 10px;
        border-radius: 999px;
        border: none;
        background: rgba(255,255,255,0.92);
        color: var(--accent);
        font-size: 12px;
        font-weight: 800;
        box-shadow: 0 8px 22px rgba(26,22,18,0.12);
      }

      .photo-info {
        display: grid;
        gap: 10px;
        padding: 14px;
      }

      .photo-info p {
        margin: 0;
        color: var(--text-secondary);
        font-size: 14px;
      }

      .like-button {
        width: fit-content;
        border: none;
        border-radius: 999px;
        padding: 8px 12px;
        background: var(--warm);
        color: var(--text-secondary);
        font-weight: 800;
      }

      .like-button.active {
        background: #fee4e2;
        color: var(--danger);
      }

      details summary {
        cursor: pointer;
        color: var(--text-secondary);
        font-size: 13px;
        font-weight: 800;
      }

      .comment-list,
      .comment-form {
        display: grid;
        gap: 10px;
        margin-top: 10px;
      }

      .comment-item {
        padding: 10px;
        border-radius: 14px;
        background: var(--warm);
      }

      .comment-item strong {
        font-size: 13px;
      }

      .comment-item p {
        margin: 4px 0;
        font-size: 13px;
      }

      .comment-item small {
        color: var(--text-muted);
      }

      .center-card {
        max-width: 520px;
        margin: 80px auto;
        padding: 26px;
        border-radius: 24px;
        background: #fff;
        border: 1px solid var(--border);
        text-align: center;
        color: var(--text-secondary);
        box-shadow: 0 20px 60px rgba(26,22,18,0.08);
      }

      .login-shell {
        min-height: 100vh;
        display: grid;
        place-items: center;
      }

      .login-card {
        width: min(100%, 440px);
        padding: 30px;
        border-radius: 32px;
        background: rgba(255,255,255,0.94);
        border: 1px solid var(--border);
        box-shadow: 0 30px 90px rgba(26,22,18,0.12);
        display: grid;
        gap: 14px;
      }

      .login-card h1 {
        margin: 0;
        font-size: 34px;
        line-height: 1.08;
        letter-spacing: -0.05em;
      }

      .login-card p {
        margin: 0;
        color: var(--text-secondary);
      }

      .cart-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: flex;
        justify-content: center;
        align-items: flex-end;
        background: rgba(26, 22, 18, 0.5);
        padding: 0;
      }

      .cart-panel {
        width: min(100%, 980px);
        height: min(90vh, 920px);
        overflow: auto;
        background: #fff;
        border-radius: 32px 32px 0 0;
        padding: 14px 18px 24px;
        box-shadow: 0 -20px 70px rgba(26,22,18,0.22);
      }

      .cart-handle {
        width: 46px;
        height: 5px;
        margin: 0 auto 14px;
        border-radius: 999px;
        background: var(--border-hover);
      }

      .cart-header {
        position: sticky;
        top: 0;
        z-index: 2;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding-bottom: 14px;
        background: rgba(255,255,255,0.96);
        backdrop-filter: blur(12px);
      }

      .cart-header h3 {
        margin: 0;
        font-size: 24px;
        letter-spacing: -0.04em;
      }

      .cart-header button,
      .lightbox-close {
        width: 42px;
        height: 42px;
        border-radius: 999px;
        border: none;
        background: var(--accent);
        color: #fff;
        font-weight: 800;
      }

      .cart-grid {
        display: grid;
        gap: 16px;
      }

      .cart-photo-card {
        display: grid;
        gap: 14px;
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: 24px;
        background: var(--surface);
      }

      .cart-photo-card img {
        width: 100%;
        height: 220px;
        object-fit: cover;
        border-radius: 18px;
      }

      .cart-photo-card > div {
        display: grid;
        gap: 10px;
      }

      .cart-photo-card label {
        font-size: 13px;
        font-weight: 800;
        color: var(--accent);
      }

      .cart-item-price {
        font-size: 18px;
        font-weight: 800;
        color: var(--accent);
      }

      .cart-order-card {
        display: grid;
        gap: 14px;
        margin-top: 18px;
        padding: 18px;
        border-radius: 24px;
        background: var(--warm);
        border: 1px solid var(--border);
      }

      .cart-order-card h4 {
        margin: 0;
        font-size: 22px;
      }

      .cart-order-card p {
        margin: 0;
        color: var(--text-secondary);
      }

      .cart-footer {
        position: sticky;
        bottom: 0;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        margin-top: 20px;
        padding-top: 16px;
        background: rgba(255,255,255,0.96);
        border-top: 1px solid var(--border);
        backdrop-filter: blur(12px);
      }

      .cart-footer div {
        display: grid;
      }

      .cart-footer small {
        color: var(--text-secondary);
        font-weight: 700;
      }

      .cart-footer strong {
        font-size: 30px;
        color: var(--accent);
      }

      .lightbox-backdrop {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: grid;
        place-items: center;
        padding: 18px;
        background: rgba(2, 6, 23, 0.92);
      }

      .lightbox-content {
        position: relative;
        max-width: 1100px;
        width: 100%;
        max-height: 92vh;
        display: grid;
        place-items: center;
      }

      .lightbox-content img {
        max-width: 100%;
        max-height: 78vh;
        object-fit: contain;
        border-radius: 18px;
      }

      .lightbox-close {
        position: absolute;
        top: -10px;
        right: 0;
        z-index: 3;
        background: rgba(255,255,255,0.16);
      }

      .lightbox-nav {
        position: absolute;
        top: 50%;
        z-index: 3;
        transform: translateY(-50%);
        width: 52px;
        height: 52px;
        border-radius: 999px;
        border: none;
        background: rgba(255,255,255,0.16);
        color: #fff;
        font-size: 36px;
      }

      .lightbox-nav.left {
        left: 14px;
      }

      .lightbox-nav.right {
        right: 14px;
      }

      .lightbox-footer {
        margin-top: 12px;
        color: #fff;
        text-align: center;
      }

      .lightbox-footer p {
        margin: 4px 0 0;
      }
/* Mobile Premium Fixes */

.ghost-button {
  min-height: 42px;
  width: auto;
  min-width: 128px;
  padding: 0 18px;
  font-size: 14px;
  box-shadow: none;
}

.quantity-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.quantity-button {
  width: 100%;
  min-height: 88px;
  padding: 14px 12px;
  border-radius: 22px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--accent);
  font-size: 18px;
  font-weight: 800;
  display: grid;
  place-items: center;
  gap: 3px;
}

.quantity-button small {
  display: block;
  color: var(--gold);
  font-size: 12px;
  font-weight: 800;
  margin-top: 2px;
}

.quantity-button.active {
  background: #fff;
  color: var(--accent);
  border: 2px solid var(--gold);
  box-shadow: 0 12px 28px rgba(201, 167, 108, 0.16);
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 14px;
  margin-top: 18px;
}

.input,
.textarea,
select {
  width: 100%;
  min-height: 64px;
  padding: 0 18px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text);
  font-size: 15px;
  outline: none;
  transition: all 0.2s ease;
}

.textarea {
  resize: vertical;
  min-height: 150px;
  padding-top: 18px;
  padding-bottom: 18px;
}

.summary-card {
  margin-top: 8px;
}

.summary-line {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  color: var(--text-secondary);
  font-size: 15px;
  padding: 4px 0;
}
      @media (min-width: 680px) {
        .masonry-grid {
          column-count: 2;
        }

        .snapkey-grid,
        .design-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .form-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .cart-photo-card {
          grid-template-columns: 240px 1fr;
        }

        .cart-photo-card img {
          height: 100%;
          min-height: 240px;
        }
      }

      @media (min-width: 920px) {
        .event-page {
          padding: 32px 28px 140px;
        }

        .album-hero {
          grid-template-columns: minmax(0, 1fr) minmax(380px, 0.9fr);
          padding: 32px;
        }

        .album-hero-visual,
        .album-hero-visual img,
        .hero-placeholder {
          min-height: 520px;
        }

        .setup-layout {
          grid-template-columns: minmax(0, 1fr) 360px;
        }

        .snapkey-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .design-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .masonry-grid {
          column-count: 3;
        }
      }

      @media (min-width: 1180px) {
        .masonry-grid {
          column-count: 4;
        }
      }

      @media (max-width: 520px) {
        .event-page {
          padding: 16px 12px 120px;
        }

        .album-hero,
        .setup-card,
        .upload-card,
        .gallery-section,
        .locked-card,
        .admin-card,
        .filter-card {
          border-radius: 24px;
        }

        .album-hero {
          padding: 18px;
        }

        .brand-row {
          margin-bottom: 22px;
        }

.primary-button,
.secondary-button,
.small-link-button {
  width: 100%;
}

.ghost-button {
  width: auto;
  min-width: 128px;
}

        .gallery-header {
          display: grid;
        }

        .photo-overlay-actions {
          opacity: 1;
          transform: none;
        }

        .summary-total strong {
          font-size: 28px;
        }

        .cart-panel {
          border-radius: 26px 26px 0 0;
        }
      }
      /* Abstand-Fix für Menge und Formular */

/* Abstand-Fix für Menge und Formular */

.quantity-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
  margin-top: 22px;
  margin-bottom: 26px;
}

.quantity-button {
  box-sizing: border-box;
  width: 100%;
  min-height: 92px;
}

.quantity-button.active {
  border: 2px solid var(--gold);
  box-shadow: 0 14px 34px rgba(201, 167, 108, 0.18);
}

.custom-quantity-wrap {
  margin-top: 0;
  display: block;
  width: 100%;
}

.form-grid {
  gap: 22px;
}

.snapkey-note-textarea {
  margin-top: 26px;
}

/* Echter Mobile-Fix gegen horizontales Wischen */

html,
body {
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
}

.event-page {
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
  box-sizing: border-box;
}

.event-shell {
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
}

.album-hero {
  width: 100%;
  max-width: 100%;
  overflow: hidden;
  box-sizing: border-box;
}

.album-hero-content {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
}

.album-hero h1,
.album-hero h1 span {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  word-break: break-word;
}

@media (max-width: 520px) {
  .event-page {
    padding-left: 8px;
    padding-right: 8px;
  }

  .album-hero {
    padding-left: 16px;
    padding-right: 16px;
  }

  .album-hero h1 {
    font-size: 34px;
    line-height: 1.08;
    letter-spacing: -0.045em;
  }

  .album-hero h1 span {
    font-size: 34px;
    line-height: 1.08;
    letter-spacing: -0.045em;
  }

  .brand-row {
    display: grid;
    grid-template-columns: 1fr auto;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .brand {
    min-width: 0;
    overflow: hidden;
  }

  .ghost-button {
    min-width: 112px;
    max-width: 132px;
    padding-left: 14px;
    padding-right: 14px;
  }
}
.album-overview-card {
  padding: 22px;
  border-radius: 30px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--border);
  box-shadow: 0 20px 60px rgba(26, 22, 18, 0.07);
  overflow: hidden;
}

.album-overview-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 18px;
}

.album-overview-header h2 {
  margin: 8px 0 0;
  font-size: 26px;
  line-height: 1.1;
  letter-spacing: -0.04em;
  color: var(--accent);
}

.album-overview-header span {
  flex-shrink: 0;
  padding: 8px 12px;
  border-radius: 999px;
  background: var(--warm);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 800;
}

.album-thumb-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  max-height: 260px;
  overflow-y: auto;
  padding-right: 4px;
}

.album-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 16px;
  overflow: hidden;
  background: var(--warm);
}

.album-thumb.selected {
  border-color: var(--gold);
  box-shadow: 0 8px 22px rgba(201, 167, 108, 0.22);
}

.album-thumb span {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.album-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.upload-camera-button {
  width: 100%;
  margin-top: 4px;
}
.admin-code-reset-box {
  display: grid;
  gap: 12px;
  margin-top: 18px;
  padding: 16px;
  border-radius: 22px;
  background: var(--warm);
  border: 1px solid var(--border);
  text-align: left;
}

.admin-code-reset-title {
  font-size: 14px;
  font-weight: 800;
  color: var(--accent);
}

.admin-code-reset-box p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
}
.lightbox-select-button {
  width: 100%;
  margin-top: 12px;
}

/* Compact phone checkout: the desktop layout and server validation stay unchanged. */
.setup-mobile-progress,.setup-mobile-navigation {display:none;}
.setup-card[hidden] {display:none!important;}
.event-edit-card {scroll-margin-top:12px;}
.event-edit-card h3 {margin:0;}
.event-edit-card>p {font-size:14px;color:var(--text-secondary);margin:0 0 8px;}
.setup-desktop-progress button,.setup-review-links button {border:1px solid var(--border);border-radius:999px;background:var(--warm);color:var(--accent);font-weight:750;cursor:pointer;padding:9px 13px;font-size:13px;min-height:44px;}
.setup-desktop-progress button:hover,.setup-review-links button:hover {border-color:var(--gold);background:#fff;}
.setup-review-links {display:flex;flex-wrap:wrap;gap:6px;}
.setup-review-links button {font-size:12px;padding:8px 10px;}
.setup-mobile-progress li button {appearance:none;border:0;background:none;color:inherit;font:inherit;display:grid;justify-items:center;gap:4px;padding:0;cursor:pointer;min-height:44px;}

.setup-step-heading {margin:0;scroll-margin-top:12px;}
.setup-mail-notice {border:1px solid var(--border);border-radius:14px;padding:12px;background:var(--warm);font-size:13px!important;}
.snapkey-quantity-controls {display:flex;align-items:center;gap:8px;margin-top:16px;}
.snapkey-minimum-note,.snapkey-subtotal {display:block;margin-top:8px;line-height:1.45;}
.empty-gallery {display:grid;gap:10px;justify-items:center;text-align:center;padding:24px;}
.empty-gallery p {margin:0;max-width:440px;}
@media (max-width:679px) {
  .event-page.setup-in-progress {padding-bottom:calc(168px + env(safe-area-inset-bottom, 0px));}
  .setup-in-progress .album-hero {display:block;padding:12px 14px;}
  .setup-in-progress .album-hero-visual,.setup-in-progress .album-hero h1,.setup-in-progress .hero-description,.setup-in-progress .hero-meta {display:none;}
  .setup-in-progress .brand-row {margin-bottom:8px;}
  .setup-in-progress .hero-event-name {font-size:18px;margin-top:8px;}
  .setup-in-progress .admin-actions {margin-top:8px;}
  .setup-card {padding:10px;scroll-margin-top:8px;}
  .setup-hero {padding:16px;border-radius:20px;}
  .setup-hero h2 {font-size:28px;line-height:1.12;}
  .setup-hero p {font-size:14px;line-height:1.5;margin-top:10px;}
  .setup-desktop-progress {display:none;}
  .setup-mobile-progress {list-style:none;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:16px 0 0;}
  .setup-mobile-progress li {display:grid;justify-items:center;gap:4px;font-size:12px;color:var(--text-secondary);text-align:center;}
  .setup-mobile-progress li span {display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--warm);font-weight:800;}
  .setup-mobile-progress li.current {color:var(--accent);font-weight:800;}
  .setup-mobile-progress li.current span {background:var(--accent);color:white;}
  .setup-mobile-progress li.done span {color:var(--accent);background:var(--gold-soft);}
  .setup-layout,.setup-main {gap:12px;margin-top:10px;min-width:0;}
  .setup-main {margin:0;}
  .setup-section,.summary-card {padding:14px;border-radius:18px;min-width:0;}
  .setup-card[data-active-step="1"] [data-setup-step]:not([data-setup-step="1"]),
  .setup-card[data-active-step="2"] [data-setup-step]:not([data-setup-step="2"]),
  .setup-card[data-active-step="3"] [data-setup-step]:not([data-setup-step="3"]),
  .setup-card:not([data-active-step="3"]) [data-setup-summary] {display:none;}
  .setup-card [data-setup-summary] {position:static;scroll-margin-top:12px;margin-top:0;}
  .snapkey-grid {grid-template-columns:minmax(0,1fr);gap:10px;}
  .snapkey-card {display:grid;grid-template-columns:82px minmax(0,1fr);border-radius:16px;}
  .snapkey-card:hover,.snapkey-card.selected {transform:none;box-shadow:none;}
  .snapkey-image {aspect-ratio:auto;height:82px;margin:10px 0 0 8px;border-radius:12px;}
  .snapkey-image span,.snapkey-body .chip-row {display:none;}
  .snapkey-body {padding:10px;min-width:0;}
  .snapkey-title-row {gap:5px;align-items:center;flex-wrap:wrap;}
  .snapkey-title-row h3 {font-size:16px;}
  .snapkey-title-row strong {font-size:12px;padding:4px 7px;white-space:nowrap;}
  .snapkey-body p {font-size:12px;line-height:1.4;margin-top:5px;}
  .snapkey-quantity-controls {gap:6px;margin-top:10px;}
  .snapkey-quantity-controls .input {padding:6px!important;min-height:44px;}
  .snapkey-quantity-controls .secondary-button {width:auto;min-width:44px;min-height:44px;padding:0!important;}
  .snapkey-minimum-note,.snapkey-subtotal {font-size:11px;margin-top:6px;}
  .setup-card .form-grid {gap:9px;}
  .setup-card .input,.setup-card select {min-height:48px;font-size:16px;padding:10px 12px;}
  .setup-card .textarea {min-height:90px;padding:10px 12px;font-size:16px;}
  .setup-mobile-navigation {position:fixed;left:0;right:0;bottom:0;z-index:90;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 12px calc(10px + env(safe-area-inset-bottom, 0px));background:white;border-top:1px solid var(--border);box-shadow:0 -8px 26px #1a161219;}
  .setup-mobile-navigation button {width:auto;min-height:44px;font-size:12px;padding:0 12px;white-space:nowrap;}
  .setup-mobile-total {display:grid;gap:2px;min-width:0;flex:1;}
  .setup-mobile-total small {font-size:10px;color:var(--text-secondary);}
  .setup-mobile-total strong {font-size:18px;color:var(--accent);}
  .setup-nav-hint {flex:0 0 100%;font-size:12px;color:#9d2929;margin:0;}
  .empty-gallery .primary-button,.empty-gallery .secondary-button {width:100%;}
}

/* Photo-print selection: clear affordance while browsing, no order until review. */
.photo-order-hint {margin:-8px 0 16px;padding:12px 14px;border:1px solid var(--border);border-radius:14px;background:var(--warm);color:var(--text-secondary);font-size:14px;line-height:1.45;}
.photo-order-hint strong {color:var(--accent);}
.photo-order-hint span {display:block;margin-top:5px;font-size:12px;}
.instant-item {position:relative;min-width:0;}
.instant-item .instant-tile {width:100%;}
.instant-print-select {position:absolute;right:4px;bottom:4px;min-height:44px;min-width:44px;padding:0 6px;border:1px solid rgba(26,22,18,.2);border-radius:10px;background:rgba(255,255,255,.96);color:var(--accent);font-size:11px;font-weight:800;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,.14);}
.instant-print-select.selected {background:var(--accent);color:#fff;border-color:#fff;}
.instant-print-select:focus-visible {outline:3px solid var(--gold);outline-offset:1px;}
.event-page.has-photo-order-selection {padding-bottom:calc(145px + env(safe-area-inset-bottom, 0px));}
.photo-order-bar {position:fixed;z-index:100;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom, 0px));width:min(calc(100% - 24px),560px);display:flex;align-items:center;gap:12px;justify-content:space-between;padding:12px;border:1px solid var(--border);border-radius:20px;background:#fff;box-shadow:0 10px 38px rgba(26,22,18,.24);}
.photo-order-bar-summary {display:grid;min-width:0;line-height:1.25;gap:4px;font-size:14px;}
.photo-order-bar-summary span {font-size:12px;color:var(--text-secondary);}
.photo-order-bar .primary-button {width:auto;min-width:0;flex-shrink:0;white-space:nowrap;min-height:48px;padding:0 16px;font-size:14px;}
.lightbox-content {max-height:calc(100dvh - 36px - env(safe-area-inset-bottom, 0px));grid-template-rows:minmax(0,1fr) auto;overflow-y:auto;}
.lightbox-content img,.lightbox-content video {max-height:min(65vh, calc(100dvh - 220px)) !important;min-height:0;}
.lightbox-close {top:0;}
.lightbox-footer {width:min(100%,440px);padding-bottom:env(safe-area-inset-bottom, 0px);}
.lightbox-footer p {max-height:64px;overflow:auto;}
.lightbox-order-button {width:100%;margin-top:8px;}
.cart-panel {height:min(90dvh,920px);padding-bottom:calc(24px + env(safe-area-inset-bottom, 0px));}
.cart-panel .photo-order-hint {margin:0 0 14px;}
@media (max-width:520px) {
  .photo-order-bar {gap:8px;padding:10px;}
  .photo-order-bar-summary {font-size:12px;}
  .photo-order-bar-summary span {font-size:11px;}
  .photo-order-bar .primary-button {font-size:13px;padding:0 12px;}
}
    `}</style>
  );
}
