"use client";

import { useState } from "react";
import { EnquiryForm } from "./EnquiryForm";
import type { SubmissionType } from "@/lib/submissions/model";

const KINDS: { id: SubmissionType; label: string }[] = [
  { id: "contact", label: "General enquiry" }, { id: "support", label: "Support request" }, { id: "custom-gift", label: "Custom gift enquiry" }, { id: "wedding-enquiry", label: "Wedding invitation enquiry" },
];
export function ContactForms() {
  const [type, setType] = useState<SubmissionType>("contact");
  return (
    <div>
      <label htmlFor="enq-kind" className="text-sm font-medium">What is this about?</label>
      <select id="enq-kind" value={type} onChange={(e) => setType(e.target.value as SubmissionType)} className="mt-1 h-11 w-full rounded-xl border border-plum/25 bg-white px-3 text-sm">
        {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
      </select>
      <div className="mt-4"><EnquiryForm key={type} type={type} /></div>
    </div>
  );
}
