import type { Metadata } from "next";
import HospitalsManagement from "./_components/hospitals-management";

export const metadata: Metadata = {
  title: "โรงพยาบาล",
};

export default function HospitalsPage() {
  return <HospitalsManagement />;
}
