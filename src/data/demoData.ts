import type { Case } from "@/types";

/**
 * Clearly labeled DEMO DATA cases and documents only.
 * IMPORTANT: No AI decisions, evidence, explanations, or analysis runs are fabricated here.
 * Run these cases through the real backend (/api/context-war) to obtain actual results.
 */
export function getDemoCases(): Case[] {
  const now = new Date();
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      case_id: "DEMO-2026-001",
      student_name: "Aarav Mehta",
      company_name: "Meridian Systems",
      drive_name: "Software Engineer 2026",
      question:
        "Is Aarav Mehta eligible to sit for the Meridian Systems Software Engineer 2026 placement drive?",
      created_at: daysAgo(5),
      updated_at: daysAgo(2),
      is_demo: true,
      documents: [
        {
          id: "D1",
          title: "Meridian Final Eligibility Policy v2",
          type: "final_policy",
          authority_level: "high",
          status: "active",
          content:
            "Minimum CGPA required is 7.5 out of 10. Candidates must have zero active backlogs at the time of registration. Eligible branches: CSE, IT, ECE.",
        },
        {
          id: "D2",
          title: "Meridian Draft Criteria Circular",
          type: "draft_policy",
          authority_level: "low",
          status: "superseded",
          related_document_id: "D1",
          content:
            "Preliminary draft suggesting minimum CGPA 8.0 and allowing only CSE students. Subject to final approval by placement committee.",
        },
        {
          id: "D3",
          title: "Controller of Examinations Academic Summary",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Student Aarav Mehta (Roll: CS22B014), Branch: Computer Science & Engineering, Cumulative GPA: 8.24 / 10.0 as of Semester 6.",
        },
        {
          id: "D4",
          title: "WhatsApp Study Group Message",
          type: "unofficial_message",
          authority_level: "low",
          status: "active",
          content:
            "Heard from a senior that Meridian raised the cutoff to 8.5 CGPA yesterday because of high applicant volume.",
        },
        {
          id: "D5",
          title: "Exam Cell Backlog Clearance Certificate",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Verified backlog status for Aarav Mehta (CS22B014): 0 active backlogs, 0 pending supplementary exams.",
        },
      ],
    },
    {
      case_id: "DEMO-2026-002",
      student_name: "Priya Nair",
      company_name: "Northstar Analytics",
      drive_name: "Data Analyst Summer Drive",
      question:
        "Does Priya Nair meet the updated backlog and CGPA criteria for Northstar Analytics?",
      created_at: daysAgo(4),
      updated_at: daysAgo(1),
      is_demo: true,
      documents: [
        {
          id: "D1",
          title: "Northstar Analytics Final Eligibility Policy",
          type: "final_policy",
          authority_level: "high",
          status: "active",
          content:
            "Minimum CGPA: 7.0. Active backlogs allowed: 0. All prior re-appear subjects must be formally cleared before drive registration.",
        },
        {
          id: "D2",
          title: "Semester 6 Backlog Register (Original)",
          type: "official_record",
          authority_level: "high",
          status: "superseded",
          content:
            "Student Priya Nair (IT22B088) has 1 active backlog in Database Management Systems (CS301).",
        },
        {
          id: "D3",
          title: "Exam Cell Revaluation & Clearance Correction",
          type: "official_correction",
          authority_level: "high",
          status: "active",
          corrects_document_id: "D2",
          related_document_id: "D2",
          content:
            "Correction to Semester 6 Backlog Register: Following revaluation result dated 10 Dec 2026, Priya Nair (IT22B088) passed CS301 with grade B. Active backlogs updated from 1 to 0.",
        },
        {
          id: "D4",
          title: "Official Cumulative Transcript Summary",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Priya Nair (IT22B088), Branch: Information Technology, Cumulative GPA: 7.62 / 10.0.",
        },
      ],
    },
    {
      case_id: "DEMO-2026-003",
      student_name: "Rohan Kulkarni",
      company_name: "Veridian FinTech",
      drive_name: "Backend Engineer Campus Drive",
      question:
        "Is Rohan Kulkarni eligible for the Veridian FinTech Backend Engineer Campus Drive?",
      created_at: daysAgo(3),
      updated_at: daysAgo(1),
      is_demo: true,
      documents: [
        {
          id: "D1",
          title: "Veridian FinTech Final Policy",
          type: "final_policy",
          authority_level: "high",
          status: "active",
          content:
            "Candidates must have a minimum CGPA of 7.2 and strictly zero active backlogs. Maximum 1 year academic gap permitted.",
        },
        {
          id: "D2",
          title: "Department Academic Standing Record",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Rohan Kulkarni (EC22B042), Branch: ECE. Active backlogs: 0. Academic gap: none.",
        },
        {
          id: "D3",
          title: "Placement Volunteer Note",
          type: "unofficial_message",
          authority_level: "low",
          status: "active",
          content:
            "Rohan mentioned verbally that his CGPA is somewhere around 7.3 after Semester 6, though the transcript is pending.",
        },
      ],
    },
    {
      case_id: "DEMO-2026-004",
      student_name: "Ananya Verma",
      company_name: "Cobalt Cloud",
      drive_name: "Platform Engineer 2026",
      question:
        "Is Ananya Verma eligible to participate in the Cobalt Cloud Platform Engineer drive?",
      created_at: daysAgo(2),
      updated_at: daysAgo(1),
      is_demo: true,
      documents: [
        {
          id: "D1",
          title: "Cobalt Cloud Final Eligibility Policy",
          type: "final_policy",
          authority_level: "high",
          status: "active",
          content:
            "Strict requirement: CGPA >= 7.0, 0 active backlogs, no active placement disciplinary hold.",
        },
        {
          id: "D2",
          title: "Official Academic Transcript Extract",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Ananya Verma (CS22B102), Branch: CSE, CGPA: 8.65 / 10.0, 0 active backlogs.",
        },
        {
          id: "D3",
          title: "Placement Disciplinary Office Record",
          type: "official_record",
          authority_level: "high",
          status: "active",
          content:
            "Active placement ban in effect for Ananya Verma (CS22B102) until March 2027 due to unexcused withdrawal after final offer acceptance in Autumn drive.",
        },
      ],
    },
  ];
}
