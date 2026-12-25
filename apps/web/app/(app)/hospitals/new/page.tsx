import type { Metadata } from "next";
import CreateHospital from "../_components/create-hospital";

export const metadata: Metadata = {
  title: "เพิ่มโรงพยาบาล",
};

export default function NewHospitalPage() {
  return <CreateHospital />;
}
