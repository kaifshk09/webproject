if(process.env.NODE_ENV != "production"){
    require('dotenv').config();
}

const express = require('express');
const app = express();
const port = 8080;
const mongoose = require('mongoose');
const dns = require('node:dns');
const listingroute = require("./routes/listings.js");
const ejs = require('ejs');
const path = require("path");
const ejsMate = require("ejs-mate");
const methodOverride = require("method-override");
const ExpressError = require("./utils/ExpressError.js");
const review = require("./models/review.js");
const reviewroute = require("./routes/review.js");
const session = require('express-session');
const { MongoStore } = require("connect-mongo");
const flash = require('connect-flash');
const passport = require('passport');
const LocalStrategy = require('passport-local');
const User = require("./models/user.js");
const userroute = require("./routes/user.js");
const { isLoggedIn } = require("./middleware.js");

// DB Connect - Local fallback (no crash)
const localURI = "mongodb://127.0.0.1:27017/wonderlust";
const defaultAtlasDnsServers = ["1.1.1.1", "8.8.8.8"];

function configureAtlasDns(atlasURI) {
    if (!atlasURI?.startsWith("mongodb+srv://")) {
        return;
    }

    const envDnsServers = (process.env.ATLAS_DNS_SERVERS || "")
        .split(",")
        .map((server) => server.trim())
        .filter(Boolean);
    const currentServers = dns.getServers();
    const hasOnlyLocalDns = currentServers.length > 0 && currentServers.every((server) => {
        return server === "127.0.0.1" || server === "::1";
    });

    if (envDnsServers.length > 0) {
        dns.setServers(envDnsServers);
        console.log(`Using Atlas DNS servers from ATLAS_DNS_SERVERS: ${envDnsServers.join(", ")}`);
    } else if (hasOnlyLocalDns) {
        dns.setServers(defaultAtlasDnsServers);
        console.log(`Node DNS was set to localhost; using Atlas DNS fallback: ${defaultAtlasDnsServers.join(", ")}`);
    }
}

function getDbTarget(uri) {
    try {
        const parsed = new URL(uri);
        return `${parsed.host}${parsed.pathname || "/"}`;
    } catch (err) {
        return "invalid MongoDB URI";
    }
}

function getAtlasURI() {
    const atlasURI = process.env.ATLASDB_URL;
    if (!atlasURI) {
        return "";
    }

    try {
        const parsed = new URL(atlasURI);
        if (!parsed.pathname || parsed.pathname === "/") {
            parsed.pathname = `/${process.env.ATLAS_DB_NAME || "wonderlust"}`;
        }
        return parsed.toString();
    } catch (err) {
        return atlasURI;
    }
}

async function main(){
    const atlasURI = getAtlasURI();
    configureAtlasDns(atlasURI);

    try {
        if (atlasURI) {
            await mongoose.connect(atlasURI);
            console.log(`MongoDB Connected to Atlas: ${getDbTarget(atlasURI)}`);
        } else {
            await mongoose.connect(localURI);
            console.log(`MongoDB Connected to Local: ${getDbTarget(localURI)}`);
        }
    } catch (err) {
        console.error(`${atlasURI ? "Atlas" : "MongoDB"} connection failed - using Local:`, err.message);
        try {
            await mongoose.connect(localURI);
            console.log(`MongoDB Connected to Local fallback: ${getDbTarget(localURI)}`);
        } catch (fallbackErr) {
            console.error('Local DB failed too - static pages only:', fallbackErr.message);
        }
    }
}
main();

app.use(methodOverride("_method"));

const store = MongoStore.create({
    mongoUrl: process.env.ATLASDB_URL || localURI,
    crypto: {
        secret: process.env.SECRET,
    },
    touchAfter: 24 * 60 * 60 // 24 hours
});

store.on("error", function(e){
    console.log("Session store error", e);
});

const sessionoptions = {
    store,
    secret: process.env.SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: {
        expires: Date.now() + 1000 * 60 * 60 * 24 * 7, // 1 week
        maxAge: 1000 * 60 * 60 * 24 * 7, // 1 week
        httpOnly: true,
    }
};


app.use(session(sessionoptions)); 
app.use(flash());
app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

app.use((req, res, next) => {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currUser = req.user;
    next();
});

app.use(express.static("public"));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true })); 
app.engine("ejs", ejsMate);
app.use(express.static(path.join(__dirname, "/public")));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use("/listings", listingroute);

app.use("/listings/:id/reviews", reviewroute);
app.use("/", userroute);

app.use((err,req, res, next) => {
    let {statusCode = 500 , message="something went wrong"} = err;
    res.render("error.ejs", {err});
});

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
