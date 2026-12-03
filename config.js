/* DCC Atlas settings. Safe to edit. The key below is a public (publishable) key. */
window.ATLAS_CONFIG = {
  // Staffly's Supabase project: Atlas signs people in through Staffly's own login.
  stafflyUrl: "https://bpwpxhsdmbkymhpjsfej.supabase.co",
  stafflyKey: "sb_publishable_-CSLD4npu9crafP-Rq7-Ug_IZN2Zh1_",

  // Guest ID for demos and portfolio shows. Only a scrambled (PBKDF2) copy of the password is stored here.
  // "until" switches the guest ID off automatically after that moment.
  guest: { id: "GUEST", name: "Guest", salt: "569ec8d8a3a6186b", iter: 150000, hash: "9720587b0fad67ad3797c1937d48127d82a937837db2f31878f46145be6af8ac", until: "2026-11-24T00:00:00+05:30" },

  // The apps shown on the home screen. status: "live" opens the app, "soon" shows Coming soon.
  // Put each app's web address in "url". An empty url shows a "not set yet" message.
  apps: [
    { id: "staffly", name: "Staffly", desc: "Attendance, leave and payroll for every location.", url: "https://toliflow.vercel.app", status: "live", icon: "pin", tint: "#e4f1ef", color: "#0f766e" },
    { id: "o2d", name: "Order to Dispatch", desc: "From PO to delivery, step by step. Okhla and Gurgaon.", url: "https://dcc-order-to-dispatch.vercel.app", status: "live", icon: "truck", tint: "#fdecef", color: "#c8102e" },
    { id: "ims", name: "IMS GoodsGuru", desc: "Live stock across Okhla, Chattarpur and Gurgaon.", url: "https://dcc-ims.vercel.app", status: "live", icon: "stock", tint: "#fdf0dc", color: "#b45309" },
    { id: "sops", name: "SOP Map", desc: "Every DCC procedure, on the real map of our network.", url: "sop-map.html?embed=1", status: "live", icon: "map", tint: "#f3ebe4", color: "#8e5f59" },
    { id: "purchase", name: "Purchase FMS", desc: "Purchase orders and follow-ups.", url: "", status: "soon", icon: "cart", tint: "#efefea", color: "#8a8a93" },
    { id: "collections", name: "Collections", desc: "Who owes what, and who to call.", url: "", status: "soon", icon: "wallet", tint: "#efefea", color: "#8a8a93" },
    { id: "brand", name: "Brand portal", desc: "Each brand sees only its own sales.", url: "https://dcc-brandview.vercel.app", status: "live", icon: "chart", tint: "#eee9fb", color: "#7c3aed" }
  ],

  // Google account used to open sheets (adds authuser to sheet links). Leave "" to let Google pick.
  sheetAccount: "dme@dccorp.in",

  // Company Google Sheets listed on the home screen (hidden from GUEST login).
  // Add a new sheet by adding one line below.
  sheets: [
    { id: "master-sales", name: "Master Sales Report", desc: "Consolidated daily and monthly sales tracking across channels.", url: "https://docs.google.com/spreadsheets/d/1M8QqKD68o2sxYppiQDs6-eqzI3Z75an4uuvp_3pnnHA/edit?gid=1214410129#gid=1214410129", category: "Sales", icon: "sheet", tint: "#e4f4ee", color: "#0f766e" },
    { id: "sfa-tally-br", name: "SFA vs Tally BR", desc: "Reconciliation between SFA sales entries and Tally books.", url: "https://docs.google.com/spreadsheets/d/1qiMCGcTXLPk76Cc1ahm93zWAtm3HborVhz_4GkxndHY/edit?gid=664678147#gid=664678147", category: "Sales", icon: "sheet", tint: "#e4f1ef", color: "#0b6b3f" },
    { id: "master-stock", name: "Master Stock Report", desc: "Live warehouse inventory levels and stock movement summary.", url: "https://docs.google.com/spreadsheets/d/1dDVvZymXxgAWUeAZdMe6fA0xqyyw0636PVUzCnVBxGg/edit?gid=1517118478#gid=1517118478", category: "Stock", icon: "sheet", tint: "#fdf0dc", color: "#b45309" },
    { id: "po-appointment", name: "PO Details and Appointment Hot Data", desc: "Purchase order status and delivery appointment schedules.", url: "https://docs.google.com/spreadsheets/d/1eL3BvaWw3TVtUjLMP5OY8KjrDwMhzq5YdLXKI5o9P2E/edit?gid=1457802925#gid=1457802925", category: "Purchase", icon: "sheet", tint: "#fdecef", color: "#c8102e" }
  ]
};
