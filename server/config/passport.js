const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const LocalStrategy = require('passport-local').Strategy;
const User = require('../models/User');

passport.use(new LocalStrategy(
  { usernameField: 'email' },
  async (email, password, done) => {
    try {
      const user = await User.findOne({ email, authMethod: 'local' });
      if (!user) return done(null, false, { message: 'Invalid credentials' });
      const match = await user.comparePassword(password);
      if (!match) return done(null, false, { message: 'Invalid credentials' });
      if (!user.isActive) return done(null, false, { message: 'Account disabled' });
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }
));

passport.use(new GoogleStrategy(
  {
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL
  },
  async (accessToken, refreshToken, profile, done) => {
    // Use both photo sources — some accounts only provide one
    const rawUrl = profile.photos?.[0]?.value || profile._json?.picture || '';
    // Request a larger version if Google provides a sized URL
    const avatarUrl = rawUrl ? rawUrl.replace(/=s\d+-c$/, '=s200-c') : '';
    try {
      let user = await User.findOne({ googleId: profile.id });
      if (!user) {
        user = await User.findOne({ email: profile.emails[0].value });
        if (user) {
          // Existing local account — link to Google and save avatar
          user.googleId = profile.id;
          user.authMethod = 'google';
          user.avatar = avatarUrl || user.avatar;
          await user.save();
        } else {
          user = await User.create({
            name: profile.displayName,
            email: profile.emails[0].value,
            googleId: profile.id,
            authMethod: 'google',
            avatar: avatarUrl,
            role: 'customer'
          });
        }
      } else if (avatarUrl && user.avatar !== avatarUrl) {
        // Always keep avatar fresh on each Google login
        user.avatar = avatarUrl;
        await user.save();
      }
      if (!user.isActive) return done(null, false, { message: 'Account disabled' });
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }
));

passport.serializeUser((user, done) => done(null, user._id));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err);
  }
});

module.exports = passport;
