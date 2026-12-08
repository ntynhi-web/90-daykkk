import { useEffect, useRef, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import type { Goal } from "../types";
import template from "./dashboard.html?raw";
import sealedPlan from "./initial-plan.txt?raw";

async function initialProfile(token: string) {
  const bytes = (base64: string) => Uint8Array.from(atob(base64.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", bytes(token), "AES-GCM", false, ["decrypt"]);
  const packet = bytes(sealedPlan);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packet.slice(0, 12) }, key, packet.slice(12));
  return JSON.parse(new TextDecoder().decode(plain));
}

export default function Planner({ uid, goals, screen, onMilestone }: { uid: string; goals: Goal[]; screen: string; onMilestone: (goalId:string,id:string,done:boolean)=>void }) {
  const journey = useRef(goals);
  journey.current = goals;
  const milestoneChange = useRef(onMilestone);
  milestoneChange.current = onMilestone;
  const currentScreen = useRef(screen);
  currentScreen.current = screen;
  const frame = useRef<HTMLIFrameElement>(null);
  const [source, setSource] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!db) return;
    const record = doc(db, "users", uid, "app", "march-dashboard");
    let active = true;
    async function open() {
      const snapshot = await getDoc(record);
      const saved = snapshot.data() || {};
      let profile = saved.profileJson ? JSON.parse(saved.profileJson) : null;
      const state = saved.json ? JSON.parse(saved.json) : null;
      const encodedWeight=new URLSearchParams(location.hash.slice(1)).get("weigh");
      let weighIn=null;
      if(encodedWeight){
        const [day,time,value]=encodedWeight.split("~");
        const kg=Number(value);
        if(/^\d{4}-\d{2}-\d{2}$/.test(day)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&kg>0&&kg<500)
          weighIn={day,time,kg,slot:time<"12:00"?"am":"pm"};
      }
      const token = new URLSearchParams(location.hash.slice(1)).get("plan");
      if (token && !profile?.lifePlan) {
        const activated = await initialProfile(token);
        profile = profile ? { ...profile, lifePlan: activated.lifePlan } : activated;
        if (!active) return;
        if (state) {
          if (!state.weightSessions?.length) state.weightSessions = [{day:"2026-12-06",slot:"am",time:"06:00",kg:profile.initialWeight}];
          const weight = state.metrics?.find((g: {id:string}) => g.id === "weight");
          if (weight && weight.baseline == null) weight.baseline = profile.initialWeight;
        }
        await setDoc(record, state ? { profileJson: JSON.stringify(profile), json: JSON.stringify(state) } : { profileJson: JSON.stringify(profile) }, { merge: true });
      }
      if (!active) return;
      if (token) history.replaceState(history.state, "", location.pathname + location.search);
      const boot = JSON.stringify({ profile, state, weighIn, screen:currentScreen.current, journey: journey.current.map(g => ({id:g.id,name:g.name, category:g.category, milestones:g.milestones || []})) }).replace(/</g, "\\u003c");
      setSource(template.replace("/*__PLANNER_BOOT__*/", () => "window.plannerBoot=" + boot + ";"));
    }
    function onSave(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if(event.data?.type === "planner-milestone" && typeof event.data.done === "boolean") {
        milestoneChange.current(event.data.goalId,event.data.id,event.data.done);
        return;
      }
      if(event.data?.type !== "planner-save" || typeof event.data.json !== "string") return;
      setDoc(record, { json: event.data.json }, { merge: true }).then(() => {
        if (active) {
          setNotice("");
          const hash=new URLSearchParams(location.hash.slice(1));
          const weigh=hash.get("weigh");
          if(weigh&&JSON.parse(event.data.json).importedWeights?.[weigh.split("~").join("|")]){
            hash.delete("weigh");history.replaceState(history.state,"",location.pathname+location.search+(hash.size?"#"+hash:""));
          }
        }
      }).catch(() => { if (active) setNotice("Chưa lưu được thay đổi lên tài khoản. Kiểm tra kết nối rồi lưu lại."); });
    }
    window.addEventListener("message", onSave);
    open().catch(() => { if (active) setNotice("Không mở được kế hoạch cá nhân. Tải lại trang để thử lại."); });
    return () => { active = false; window.removeEventListener("message", onSave); };
  }, [uid]);
  const selectScreen = () => frame.current?.contentWindow?.postMessage({type:"planner-screen",screen:currentScreen.current},location.origin);
  useEffect(selectScreen,[screen,source]);
  return <div>
    {notice && <p role="alert" className="p-3 text-rose-700">{notice}</p>}
    {source ? <iframe ref={frame} srcDoc={source} title="Dashboard kế hoạch cá nhân" onLoad={selectScreen} className="block h-[calc(100dvh-145px)] md:h-[calc(100dvh-110px)] w-full border-0" /> : <p className="p-4">Đang mở kế hoạch…</p>}
  </div>;
}
