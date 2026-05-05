const Joi = require('joi');

module.exports.listingSchema = Joi.object({
    listing: Joi.object({
        title: Joi.string().required(),
        description: Joi.string().required(),
        image: Joi.object({
            filename: Joi.string().allow("").allow(null),
            url: Joi.string().allow("")
        }).allow(null),

        location: Joi.string().required(),
        country: Joi.string().required(),
        price: Joi.number().required().min(0),
        geometry: Joi.object({
            type: Joi.string().valid('Point'),
            coordinates: Joi.array().items(Joi.number()).length(2).allow(null)
        }).allow(null),
    }).required()
})


module.exports.reviewSchema = Joi.object({
    review: Joi.object({
        rating: Joi.number().required().min(1).max(5),
        comment: Joi.string().required()
    }).required()
});
