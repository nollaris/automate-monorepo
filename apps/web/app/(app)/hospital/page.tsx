import type { Metadata } from "next";
import HospitalsManagement from "./_components/hospitals-management";

export const metadata: Metadata = {
  title: "Hospitals",
};

export default function HospitalPage() {
  return <HospitalsManagement />;
}
