/**
 * Real model output for the demo zone Kajupada on Saturday 14 Nov 2026,
 * captured from GET /api/predictions/zone/{id}/timeline. Used on the public
 * landing page, which cannot call the signed-in API.
 */
export interface DemoHour {
  h: number
  r: number
  l: string
  c: string
  n: number
  why: string[]
  parts: { history: number; severity: number; baseline: number }
}

export const DEMO_ZONE = "Kajupada"
export const DEMO_DAY = "Saturday"

export const DEMO_FORECAST: DemoHour[] = [
 {
  "h": 0,
  "r": 0.734,
  "l": "Critical",
  "c": "Vandalism",
  "n": 361,
  "why": [
   "361 incidents recorded in this zone between 00:00 and 01:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 1,
  "r": 0.734,
  "l": "Critical",
  "c": "Theft",
  "n": 394,
  "why": [
   "394 incidents recorded in this zone between 01:00 and 02:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 2,
  "r": 0.734,
  "l": "Critical",
  "c": "Vandalism",
  "n": 325,
  "why": [
   "325 incidents recorded in this zone between 02:00 and 03:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 3,
  "r": 0.686,
  "l": "Critical",
  "c": "Theft",
  "n": 383,
  "why": [
   "383 incidents recorded in this zone between 03:00 and 04:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.052,
   "baseline": 0.234
  }
 },
 {
  "h": 4,
  "r": 0.734,
  "l": "Critical",
  "c": "Vandalism",
  "n": 401,
  "why": [
   "401 incidents recorded in this zone between 04:00 and 05:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 5,
  "r": 0.611,
  "l": "Critical",
  "c": "Robbery",
  "n": 189,
  "why": [
   "189 incidents recorded in this zone between 05:00 and 06:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely robbery (13%), then theft (10%), burglary (10%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.277,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 6,
  "r": 0.57,
  "l": "Critical",
  "c": "Theft",
  "n": 161,
  "why": [
   "161 incidents recorded in this zone between 06:00 and 07:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely theft (11%), then shoplifting (11%), robbery (9%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.236,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 7,
  "r": 0.586,
  "l": "Critical",
  "c": "Shoplifting",
  "n": 172,
  "why": [
   "172 incidents recorded in this zone between 07:00 and 08:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely shoplifting (14%), then vandalism (10%), burglary (9%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.252,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 8,
  "r": 0.652,
  "l": "Critical",
  "c": "Robbery",
  "n": 217,
  "why": [
   "217 incidents recorded in this zone between 08:00 and 09:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely robbery (17%), then burglary (12%), shoplifting (11%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.318,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 9,
  "r": 0.642,
  "l": "Critical",
  "c": "Vandalism",
  "n": 210,
  "why": [
   "210 incidents recorded in this zone between 09:00 and 10:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely vandalism (16%), then robbery (12%), shoplifting (11%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.308,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 10,
  "r": 0.655,
  "l": "Critical",
  "c": "Burglary",
  "n": 219,
  "why": [
   "219 incidents recorded in this zone between 10:00 and 11:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "Most likely burglary (14%), then theft (13%), vandalism (12%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.321,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 11,
  "r": 0.709,
  "l": "Critical",
  "c": "Robbery",
  "n": 256,
  "why": [
   "256 incidents recorded in this zone between 11:00 and 12:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.375,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 12,
  "r": 0.706,
  "l": "Critical",
  "c": "Vandalism",
  "n": 254,
  "why": [
   "254 incidents recorded in this zone between 12:00 and 13:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.372,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 13,
  "r": 0.716,
  "l": "Critical",
  "c": "Robbery",
  "n": 261,
  "why": [
   "261 incidents recorded in this zone between 13:00 and 14:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.382,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 14,
  "r": 0.724,
  "l": "Critical",
  "c": "Vandalism",
  "n": 266,
  "why": [
   "266 incidents recorded in this zone between 14:00 and 15:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.39,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 15,
  "r": 0.734,
  "l": "Critical",
  "c": "Vandalism",
  "n": 295,
  "why": [
   "295 incidents recorded in this zone between 15:00 and 16:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 16,
  "r": 0.734,
  "l": "Critical",
  "c": "Shoplifting",
  "n": 276,
  "why": [
   "276 incidents recorded in this zone between 16:00 and 17:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 17,
  "r": 0.734,
  "l": "Critical",
  "c": "Burglary",
  "n": 290,
  "why": [
   "290 incidents recorded in this zone between 17:00 and 18:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 18,
  "r": 0.734,
  "l": "Critical",
  "c": "Robbery",
  "n": 322,
  "why": [
   "322 incidents recorded in this zone between 18:00 and 19:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 19,
  "r": 0.734,
  "l": "Critical",
  "c": "Robbery",
  "n": 344,
  "why": [
   "344 incidents recorded in this zone between 19:00 and 20:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 20,
  "r": 0.734,
  "l": "Critical",
  "c": "Robbery",
  "n": 325,
  "why": [
   "325 incidents recorded in this zone between 20:00 and 21:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 },
 {
  "h": 21,
  "r": 0.709,
  "l": "Critical",
  "c": "Theft",
  "n": 338,
  "why": [
   "338 incidents recorded in this zone between 21:00 and 22:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.075,
   "baseline": 0.234
  }
 },
 {
  "h": 22,
  "r": 0.709,
  "l": "Critical",
  "c": "Shoplifting",
  "n": 350,
  "why": [
   "350 incidents recorded in this zone between 22:00 and 23:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.075,
   "baseline": 0.234
  }
 },
 {
  "h": 23,
  "r": 0.734,
  "l": "Critical",
  "c": "Vandalism",
  "n": 349,
  "why": [
   "349 incidents recorded in this zone between 23:00 and 00:00 over 2 years (6958 in total for the zone).",
   "Long-run risk score for this zone is 0.78 (0 to 1).",
   "November sees 29% more incidents than an average month."
  ],
  "parts": {
   "history": 0.4,
   "severity": 0.1,
   "baseline": 0.234
  }
 }
]

/** Second demo zone with a clearer daily pattern (Gorai Depot, a bus and rail hub), same day. */
export const EXPLORER_ZONE = "Gorai Depot"
export const EXPLORER_FORECAST: DemoHour[] = [
 {
  "h": 0,
  "r": 0.406,
  "l": "Medium",
  "c": "Robbery",
  "n": 94,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "94 incidents recorded in this zone between 00:00 and 01:00 over 2 years (2469 in total for the zone).",
   "Most likely robbery (18%), then vehicle theft (15%), shoplifting (12%). Expected severity 1.8 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.138,
   "severity": 0.082,
   "baseline": 0.186
  }
 },
 {
  "h": 1,
  "r": 0.509,
  "l": "High",
  "c": "Robbery",
  "n": 152,
  "why": [
   "152 incidents recorded in this zone between 01:00 and 02:00 over 2 years (2469 in total for the zone).",
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "Most likely robbery (16%), then vandalism (12%), burglary (12%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.223,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 2,
  "r": 0.469,
  "l": "High",
  "c": "Burglary",
  "n": 125,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "125 incidents recorded in this zone between 02:00 and 03:00 over 2 years (2469 in total for the zone).",
   "Most likely burglary (14%), then vehicle theft (14%), vandalism (13%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.183,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 3,
  "r": 0.466,
  "l": "High",
  "c": "Burglary",
  "n": 123,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "123 incidents recorded in this zone between 03:00 and 04:00 over 2 years (2469 in total for the zone).",
   "Most likely burglary (14%), then theft (14%), robbery (12%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.18,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 4,
  "r": 0.463,
  "l": "High",
  "c": "Theft",
  "n": 121,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "121 incidents recorded in this zone between 04:00 and 05:00 over 2 years (2469 in total for the zone).",
   "Most likely theft (19%), then shoplifting (15%), vandalism (15%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.177,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 5,
  "r": 0.362,
  "l": "Medium",
  "c": "Burglary",
  "n": 52,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "Most likely burglary (15%), then shoplifting (12%), vandalism (12%). Expected severity 2.0 on a 1 to 4 scale.",
   "52 incidents recorded in this zone between 05:00 and 06:00 over 2 years (2469 in total for the zone)."
  ],
  "parts": {
   "history": 0.076,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 6,
  "r": 0.372,
  "l": "Medium",
  "c": "Theft",
  "n": 59,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "Most likely theft (14%), then robbery (14%), vandalism (13%). Expected severity 2.0 on a 1 to 4 scale.",
   "59 incidents recorded in this zone between 06:00 and 07:00 over 2 years (2469 in total for the zone)."
  ],
  "parts": {
   "history": 0.086,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 7,
  "r": 0.386,
  "l": "Medium",
  "c": "Burglary",
  "n": 68,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "68 incidents recorded in this zone between 07:00 and 08:00 over 2 years (2469 in total for the zone).",
   "Most likely burglary (22%), then vehicle theft (15%), theft (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.1,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 8,
  "r": 0.397,
  "l": "Medium",
  "c": "Vandalism",
  "n": 76,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "76 incidents recorded in this zone between 08:00 and 09:00 over 2 years (2469 in total for the zone).",
   "Most likely vandalism (18%), then vehicle theft (18%), burglary (17%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.111,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 9,
  "r": 0.413,
  "l": "Medium",
  "c": "Shoplifting",
  "n": 87,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "87 incidents recorded in this zone between 09:00 and 10:00 over 2 years (2469 in total for the zone).",
   "Most likely shoplifting (22%), then burglary (16%), theft (13%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.127,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 10,
  "r": 0.406,
  "l": "Medium",
  "c": "Vandalism",
  "n": 82,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "82 incidents recorded in this zone between 10:00 and 11:00 over 2 years (2469 in total for the zone).",
   "Most likely vandalism (16%), then robbery (15%), vehicle theft (13%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.12,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 11,
  "r": 0.438,
  "l": "High",
  "c": "Shoplifting",
  "n": 104,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "104 incidents recorded in this zone between 11:00 and 12:00 over 2 years (2469 in total for the zone).",
   "Most likely shoplifting (16%), then vandalism (16%), vehicle theft (16%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.152,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 12,
  "r": 0.416,
  "l": "Medium",
  "c": "Vandalism",
  "n": 89,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "89 incidents recorded in this zone between 12:00 and 13:00 over 2 years (2469 in total for the zone).",
   "Most likely vandalism (18%), then theft (18%), burglary (16%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.13,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 13,
  "r": 0.424,
  "l": "High",
  "c": "Shoplifting",
  "n": 94,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "94 incidents recorded in this zone between 13:00 and 14:00 over 2 years (2469 in total for the zone).",
   "Most likely shoplifting (20%), then vehicle theft (16%), vandalism (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.138,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 14,
  "r": 0.428,
  "l": "High",
  "c": "Theft",
  "n": 97,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "97 incidents recorded in this zone between 14:00 and 15:00 over 2 years (2469 in total for the zone).",
   "Most likely theft (19%), then shoplifting (18%), vehicle theft (13%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.142,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 15,
  "r": 0.427,
  "l": "High",
  "c": "Theft",
  "n": 96,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "96 incidents recorded in this zone between 15:00 and 16:00 over 2 years (2469 in total for the zone).",
   "Most likely theft (16%), then vandalism (16%), shoplifting (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.141,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 16,
  "r": 0.454,
  "l": "High",
  "c": "Vandalism",
  "n": 115,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "115 incidents recorded in this zone between 16:00 and 17:00 over 2 years (2469 in total for the zone).",
   "Most likely vandalism (19%), then robbery (16%), vehicle theft (15%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.168,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 17,
  "r": 0.45,
  "l": "High",
  "c": "Burglary",
  "n": 112,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "112 incidents recorded in this zone between 17:00 and 18:00 over 2 years (2469 in total for the zone).",
   "Most likely burglary (17%), then theft (16%), shoplifting (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.164,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 18,
  "r": 0.487,
  "l": "High",
  "c": "Vehicle theft",
  "n": 137,
  "why": [
   "137 incidents recorded in this zone between 18:00 and 19:00 over 2 years (2469 in total for the zone).",
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "Most likely vehicle theft (16%), then robbery (14%), vandalism (13%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.201,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 19,
  "r": 0.465,
  "l": "High",
  "c": "Robbery",
  "n": 122,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "122 incidents recorded in this zone between 19:00 and 20:00 over 2 years (2469 in total for the zone).",
   "Most likely robbery (20%), then theft (19%), vehicle theft (11%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.179,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 20,
  "r": 0.478,
  "l": "High",
  "c": "Theft",
  "n": 131,
  "why": [
   "131 incidents recorded in this zone between 20:00 and 21:00 over 2 years (2469 in total for the zone).",
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "Most likely theft (16%), then shoplifting (15%), vandalism (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.192,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 21,
  "r": 0.452,
  "l": "High",
  "c": "Robbery",
  "n": 113,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "113 incidents recorded in this zone between 21:00 and 22:00 over 2 years (2469 in total for the zone).",
   "Most likely robbery (17%), then theft (12%), burglary (12%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.166,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 22,
  "r": 0.43,
  "l": "High",
  "c": "Robbery",
  "n": 98,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "98 incidents recorded in this zone between 22:00 and 23:00 over 2 years (2469 in total for the zone).",
   "Most likely robbery (19%), then vandalism (18%), burglary (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.144,
   "severity": 0.1,
   "baseline": 0.186
  }
 },
 {
  "h": 23,
  "r": 0.465,
  "l": "High",
  "c": "Robbery",
  "n": 122,
  "why": [
   "Long-run risk score for this zone is 0.62 (0 to 1).",
   "122 incidents recorded in this zone between 23:00 and 00:00 over 2 years (2469 in total for the zone).",
   "Most likely robbery (18%), then burglary (16%), shoplifting (14%). Expected severity 2.0 on a 1 to 4 scale."
  ],
  "parts": {
   "history": 0.179,
   "severity": 0.1,
   "baseline": 0.186
  }
 }
]
